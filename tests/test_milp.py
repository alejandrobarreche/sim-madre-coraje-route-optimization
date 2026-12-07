from __future__ import annotations

import datetime as dt
from dataclasses import replace

import pandas as pd
import pytest

from madre_coraje.params import Params, Solver
from madre_coraje.pipeline import benchmark_summary
from madre_coraje.routing.benchmark import compare, synthetic_problem
from madre_coraje.routing.problem import Node, build_daily_plan
from madre_coraje.routing.solvers.milp_highs import solve_milp
from madre_coraje.routing.validate import ContainerInfo, validate_plan

pytestmark = pytest.mark.slow


@pytest.fixture(scope="module")
def fast(params: Params) -> Params:
    return params.model_copy(update={"solver": Solver(solution_limit=100, time_limit_s=30)})


def test_milp_plan_is_feasible_and_never_worse_than_ortools(
    containers: pd.DataFrame, distances: pd.DataFrame, index: dict[str, ContainerInfo], fast: Params
) -> None:
    problem = synthetic_problem(containers, distances, fast, n=7, replicate=1)
    row = compare("test", problem, milp_time_limit_s=30)
    assert row["milp_optimal"]
    assert row["milp_eur"] <= row["ortools_eur"] + 0.01
    plan = build_daily_plan(problem, solve_milp(problem, 30), "S1", dt.date(2026, 11, 23), params_hash="t")
    report = validate_plan(plan, distances, index, fast)
    assert report.ok, report.violations
    assert plan.kpis.n_containers == 7


def test_milp_drops_cheap_optional_and_keeps_mandatory(
    containers: pd.DataFrame, distances: pd.DataFrame, fast: Params
) -> None:
    problem = synthetic_problem(containers, distances, fast, n=5, replicate=2)
    far = containers[containers["tipo"] == "TEX"].iloc[-1]
    optional = Node(id=str(far["id"]), barrio=str(far["barrio"]), restricted=False, load_kg=50,
                    mandatory=False, penalty_eur=0.01)  # fmt: skip
    solution = solve_milp(replace(problem, nodes=[*problem.nodes, optional]), 30)
    assert solution.dropped == [optional.id]
    assert sum(len(t) for t in solution.trips) == 5


def test_benchmark_summary_separates_proven_optima_from_timeouts() -> None:
    rows = [
        {"containers": 6, "milp_optimal": True, "ortools_gap": 0.0, "ortools_eur": 10.0, "milp_eur": 10.0,
         "ortools_s": 0.1, "milp_s": 0.2},
        {"containers": 12, "milp_optimal": False, "ortools_gap": 0.2, "ortools_eur": 9.9, "milp_eur": 10.0,
         "ortools_s": 0.5, "milp_s": 60.0},
    ]  # fmt: skip
    summary = benchmark_summary(rows)
    assert summary["ortools_matches_optimum"] == 1
    assert summary["ortools_not_worse_on_timeouts"] == 1
    assert summary["max_gap_when_optimal"] == 0.0
    assert summary["max_bound_gap_on_timeouts"] == 0.2
    assert summary["smallest_milp_timeout"] == 12
