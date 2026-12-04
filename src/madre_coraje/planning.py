"""Une selección y rutas: de la tabla de riesgo a un DailyPlan validado y al estado de cada contenedor."""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass
from typing import Any

import pandas as pd

from madre_coraje.contracts import ContainerState, DailyPlan, FillSource, Scenario, Waste
from madre_coraje.params import Params, hhmm_to_min
from madre_coraje.routing.model import container_index
from madre_coraje.routing.problem import Node, RoutingProblem, RoutingSolution, build_daily_plan
from madre_coraje.routing.solvers.ortools_vrp import solve_ortools
from madre_coraje.routing.validate import validate_plan

Z90 = 1.645


@dataclass(frozen=True)
class DayResult:
    plan: DailyPlan
    states: list[ContainerState]
    solution: RoutingSolution
    selection: pd.DataFrame


def nodes_from_selection(selection: pd.DataFrame, containers: pd.DataFrame, params: Params) -> list[Node]:
    info = containers.set_index("id")
    reading_min = hhmm_to_min(params.planning.sensor_reading_time)
    return [
        Node(
            id=str(cid),
            barrio=str(info.at[cid, "barrio"]),
            restricted=bool(info.at[cid, "zona_restringida"]),
            load_kg=float(row["load_kg"]),
            penalty_eur=float(row["penalty_eur"]),
            mandatory=bool(row["mandatory"]),
            urgency=float(row["overflow_prob"]),
            level_kg=float(row["level_kg"]),
            rate_kg_per_min=float(row["rate_kg_per_min"]),
            reference_min=float(reading_min),
            capacity_kg=float(row["capacity_kg"]),
        )
        for cid, row in selection[selection["candidate"]].iterrows()
    ]


def plan_day(
    selection: pd.DataFrame,
    containers: pd.DataFrame,
    distances: pd.DataFrame,
    params: Params,
    *,
    waste: Waste,
    scenario: Scenario,
    date: dt.date,
    params_hash: str,
    fill_source: FillSource,
) -> DayResult:
    problem = RoutingProblem(waste, nodes_from_selection(selection, containers, params), distances, params)
    solution = solve_ortools(problem)
    visited = {cid for trip in solution.trips for cid in trip}
    not_visited = selection.index.difference(pd.Index(sorted(visited)))
    plan = build_daily_plan(
        problem,
        solution,
        scenario,
        date,
        params_hash=params_hash,
        expected_overflows=float(selection.loc[not_visited, "overflow_prob"].sum()),
    )
    report = validate_plan(plan, distances, container_index(containers), params)
    if not report.ok:
        raise RuntimeError(f"Plan {scenario} {waste} no factible: {report.violations}")
    states = container_states(selection, containers, visited, set(plan.postponed), fill_source)
    return DayResult(plan, states, solution, selection)


def container_states(
    selection: pd.DataFrame,
    containers: pd.DataFrame,
    visited: set[str],
    postponed: set[str],
    fill_source: FillSource,
) -> list[ContainerState]:
    info = containers.set_index("id")
    states = []
    for cid, row in selection.iterrows():
        meta: dict[Any, Any] = info.loc[str(cid)].to_dict()
        spread = Z90 * float(row["level_sd_pct"])
        states.append(
            ContainerState(
                id=str(cid),
                waste=meta["tipo"],
                barrio=meta["barrio"],
                location_type=meta["ubicacion"],
                lat=meta["lat"],
                lon=meta["lon"],
                capacity_kg=meta["capacidad_kg"],
                restricted=meta["zona_restringida"],
                current_sector=meta["sector_actual"],
                fill_pct=round(float(row["level_pct"]), 1),
                fill_pct_low=round(max(float(row["level_pct"]) - spread, 0.0), 1),
                fill_pct_high=round(min(float(row["level_pct"]) + spread, 100.0), 1),
                fill_source=fill_source if row["level_source"] == "reading" else "estimated",
                overflow_prob=round(float(row["overflow_prob"]), 4),
                selected=bool(row["mandatory"]) or str(cid) in visited,
                postponed=str(cid) in postponed,
            )
        )
    return states


def day_summary(result: DayResult) -> dict[str, Any]:
    plan, selection = result.plan, result.selection
    return {
        "kpis": plan.kpis.model_dump(mode="json"),
        "trips": len(plan.trips),
        "trip_loads_kg": [round(t.load_kg, 1) for t in plan.trips],
        "mandatory": int(selection["mandatory"].sum()),
        "candidates": int(selection["candidate"].sum()),
        "optional_taken": int((~selection["mandatory"] & selection.index.isin(_visited(plan))).sum()),
        "postponed": plan.postponed,
        "saturated_at_reading": int(selection["saturated"].sum()),
        "imputed_readings": int((selection["level_source"] == "imputed").sum()),
        "solver_wall_time_s": result.solution.wall_time_s,
        "solver_stopped_by_time": result.solution.stopped_by_time,
    }


def _visited(plan: DailyPlan) -> list[str]:
    return [s.container_id for t in plan.trips for s in t.stops]
