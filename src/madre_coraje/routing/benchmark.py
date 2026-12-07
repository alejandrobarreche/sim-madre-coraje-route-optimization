"""Comparación OR-Tools frente a MILP exacto por tamaño de instancia (#11, ADR-0003)."""

from __future__ import annotations

import math
from collections.abc import Iterable
from dataclasses import replace
from typing import Any

import numpy as np
import pandas as pd

from madre_coraje.contracts import Waste
from madre_coraje.params import Params
from madre_coraje.routing.problem import Node, RoutingProblem
from madre_coraje.routing.solvers.milp_highs import solve_milp
from madre_coraje.routing.solvers.ortools_vrp import solve_ortools

SEED = 2026


def synthetic_problem(
    containers: pd.DataFrame,
    distances: pd.DataFrame,
    params: Params,
    *,
    n: int,
    replicate: int,
    waste: Waste = "TEX",
) -> RoutingProblem:
    """n contenedores al azar del residuo con cargas entre el 45 % y el 100 % de su capacidad."""
    rng = np.random.default_rng(SEED + 100 * n + replicate)
    pool = containers[containers["tipo"] == waste].reset_index(drop=True)
    rows = pool.iloc[np.sort(rng.choice(len(pool), size=n, replace=False))]
    capacity = params.waste[waste].container_capacity_kg
    nodes = [
        Node(
            id=str(r["id"]),
            barrio=str(r["barrio"]),
            restricted=bool(r["zona_restringida"]),
            load_kg=round(float(rng.uniform(0.45, 1.0) * capacity), 1),
        )
        for r in rows.to_dict("records")
    ]
    return with_tight_trips(RoutingProblem(waste, nodes, distances, params))


def with_tight_trips(problem: RoutingProblem) -> RoutingProblem:
    # el MILP crece con el número de viajes posibles: se da uno más de los que exige la carga obligatoria
    q = problem.params.waste[problem.waste].vehicle_capacity_kg
    load = sum(node.load_kg for node in problem.nodes if node.mandatory)
    return replace(problem, max_trips=math.ceil(load / q) + 1)


def compare(name: str, problem: RoutingProblem, milp_time_limit_s: float) -> dict[str, Any]:
    heuristic = solve_ortools(problem)
    exact = solve_milp(problem, milp_time_limit_s)
    bound = float(exact.extra["bound_eur"])
    reference = exact.objective_eur if not exact.stopped_by_time else bound
    return {
        "instance": name,
        "containers": len(problem.nodes),
        "max_trips": problem.trips_bound,
        "ortools_eur": round(heuristic.objective_eur, 3),
        "ortools_s": round(heuristic.wall_time_s, 2),
        "milp_eur": round(exact.objective_eur, 3),
        "milp_bound_eur": round(bound, 3),
        "milp_s": round(exact.wall_time_s, 2),
        "milp_optimal": not exact.stopped_by_time,
        # frente al óptimo si el MILP terminó; si no, frente a su cota inferior (cota superior del gap)
        "ortools_gap": round(max(heuristic.objective_eur - reference, 0.0) / reference, 5),
    }


def run_benchmark(
    cases: Iterable[tuple[str, RoutingProblem]], milp_time_limit_s: float
) -> list[dict[str, Any]]:
    return [compare(name, problem, milp_time_limit_s) for name, problem in cases]
