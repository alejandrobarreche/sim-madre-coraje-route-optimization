from __future__ import annotations

import datetime as dt

import pandas as pd
import pytest

from madre_coraje.contracts import DailyPlan, Waste
from madre_coraje.params import Params, Solver
from madre_coraje.routing.problem import Node, RoutingProblem, RoutingSolution, build_daily_plan
from madre_coraje.routing.solvers import ortools_vrp
from madre_coraje.routing.solvers.ortools_vrp import solve_ortools
from madre_coraje.routing.validate import ContainerInfo, validate_plan

pytestmark = pytest.mark.slow
DATE = dt.date(2026, 11, 23)


@pytest.fixture(scope="module")
def fast(params: Params) -> Params:
    return params.model_copy(update={"solver": Solver(solution_limit=100, time_limit_s=30)})


def nodes_for(containers: pd.DataFrame, waste: str, kg: float, **kwargs: object) -> list[Node]:
    rows = containers[containers["tipo"] == waste]
    return [
        Node(id=r.id, barrio=r.barrio, restricted=bool(r.zona_restringida), load_kg=kg, **kwargs)  # type: ignore[arg-type]
        for r in rows.itertuples()
    ]


def solve(
    waste: Waste, nodes: list[Node], distances: pd.DataFrame, params: Params
) -> tuple[RoutingProblem, DailyPlan]:
    problem = RoutingProblem(waste, nodes, distances, params)
    return problem, build_daily_plan(problem, solve_ortools(problem), "S1", DATE, params_hash="test")


def assert_valid(
    plan: DailyPlan, distances: pd.DataFrame, index: dict[str, ContainerInfo], params: Params
) -> None:
    report = validate_plan(plan, distances, index, params)
    assert report.ok, report.violations


def test_mandatory_containers_are_all_visited(containers, distances, index, fast) -> None:
    nodes = nodes_for(containers, "TEX", 120)[:10]
    _, plan = solve("TEX", nodes, distances, fast)
    assert_valid(plan, distances, index, fast)
    assert plan.kpis.n_containers == 10
    assert plan.postponed == []


def test_capacity_splits_the_day_into_trips(containers, distances, index, fast) -> None:
    nodes = nodes_for(containers, "TEX", 200)[:12]
    _, plan = solve("TEX", nodes, distances, fast)
    assert_valid(plan, distances, index, fast)
    assert len(plan.trips) >= 2
    assert all(t.load_kg <= fast.waste["TEX"].vehicle_capacity_kg for t in plan.trips)


def test_centro_is_served_before_eleven(containers, distances, index, fast) -> None:
    tex = nodes_for(containers, "TEX", 150)
    centro = [n for n in tex if n.restricted]
    others = [n for n in tex if not n.restricted][-12:]
    _, plan = solve("TEX", others + centro, distances, fast)
    assert_valid(plan, distances, index, fast)
    arrivals = {s.container_id: s.arrival_min for t in plan.trips for s in t.stops}
    assert all(arrivals[n.id] <= fast.operations.restricted_end_min for n in centro)


def test_overload_postpones_the_least_urgent(containers, distances, index, fast) -> None:
    ace = nodes_for(containers, "ACE", 130)
    nodes = [
        Node(
            id=n.id,
            barrio=n.barrio,
            restricted=n.restricted,
            load_kg=n.load_kg,
            urgency=0.9 if k % 2 else 0.1,
        )
        for k, n in enumerate(ace)
    ]
    problem, plan = solve("ACE", nodes, distances, fast)
    assert_valid(plan, distances, index, fast)
    assert plan.postponed, "30 × 130 kg no caben en una jornada de furgoneta"
    urgency = {n.id: n.urgency for n in problem.nodes}
    assert {urgency[c] for c in plan.postponed} == {0.1}
    assert plan.postponed == sorted(plan.postponed, key=lambda c: -urgency[c])


def test_optional_container_only_if_its_penalty_pays_the_detour(containers, distances, index, fast) -> None:
    base = nodes_for(containers, "TEX", 100)[:5]
    far = nodes_for(containers, "TEX", 100)[-1]
    cheap = Node(
        id=far.id, barrio=far.barrio, restricted=False, load_kg=100, mandatory=False, penalty_eur=0.01
    )
    dear = Node(id=far.id, barrio=far.barrio, restricted=False, load_kg=100, mandatory=False, penalty_eur=500)
    _, skipped = solve("TEX", [*base, cheap], distances, fast)
    _, taken = solve("TEX", [*base, dear], distances, fast)
    assert_valid(taken, distances, index, fast)
    visited = lambda plan: {s.container_id for t in plan.trips for s in t.stops}  # noqa: E731
    assert far.id not in visited(skipped)
    assert skipped.postponed == []
    assert far.id in visited(taken)


def test_same_instance_same_route(containers, distances, fast) -> None:
    nodes = nodes_for(containers, "TEX", 180)[10:22]
    _, first = solve("TEX", nodes, distances, fast)
    _, second = solve("TEX", nodes, distances, fast)
    assert first == second


def test_dropped_mandatory_triggers_insertion_retry(monkeypatch: pytest.MonkeyPatch, params: Params) -> None:
    calls: list[int] = []

    def fake(problem: RoutingProblem, strategy: int) -> RoutingSolution:
        calls.append(strategy)
        if strategy == ortools_vrp.FIRST_SOLUTION:
            return RoutingSolution([], ["A"], "x", objective_eur=2e6, wall_time_s=1.0, stopped_by_time=True)
        return RoutingSolution([["A"]], [], "x", objective_eur=10.0, wall_time_s=0.1)

    monkeypatch.setattr(ortools_vrp, "_solve_with", fake)
    problem = RoutingProblem(
        "TEX", [Node(id="A", barrio="Centro", restricted=False, load_kg=10)], pd.DataFrame(), params
    )
    solution = ortools_vrp.solve_ortools(problem)
    assert calls == [ortools_vrp.FIRST_SOLUTION, ortools_vrp.FALLBACK_SOLUTION]
    assert solution.trips == [["A"]]
    assert not solution.stopped_by_time
    assert solution.wall_time_s == pytest.approx(1.1)
