"""Red sintética del tamaño de Madre Coraje y descomposición por nave (#24, ADR-0006, S-28, S-29)."""

from __future__ import annotations

import datetime as dt
import math
import statistics
import time
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd

from madre_coraje.contracts import Waste
from madre_coraje.params import WASTES, Params
from madre_coraje.routing.problem import Node, RoutingProblem, RoutingSolution, build_daily_plan
from madre_coraje.routing.solvers.ortools_vrp import solve_ortools
from madre_coraje.routing.validate import ContainerInfo, validate_plan

KM_PER_DEGREE = 111.32
LOAD_SHARE = (0.45, 1.0)  # mismas cargas que el banco de pruebas de ADR-0003


@dataclass(frozen=True)
class SyntheticNetwork:
    depots: pd.DataFrame
    containers: pd.DataFrame


def jerez_template(containers: pd.DataFrame, depot_lat: float, depot_lon: float) -> pd.DataFrame:
    """Posición de cada contenedor de Jerez en km respecto a Guadalcacín (proyección equirrectangular)."""
    scale_x = KM_PER_DEGREE * math.cos(math.radians(depot_lat))
    return pd.DataFrame(
        {
            "tipo": containers["tipo"].to_numpy(),
            "barrio": containers["barrio"].to_numpy(),
            "zona_restringida": containers["zona_restringida"].to_numpy(dtype=bool),
            "dx": (containers["lon"].to_numpy() - depot_lon) * scale_x,
            "dy": (containers["lat"].to_numpy() - depot_lat) * KM_PER_DEGREE,
        }
    )


def _depots(params: Params, rng: np.random.Generator) -> pd.DataFrame:
    sc = params.scale
    rows = []
    for city, members in enumerate(np.array_split(np.arange(sc.depots), sc.cities)):
        cx = city * sc.city_spacing_km
        phase = rng.uniform(0, 2 * math.pi)
        for k, number in enumerate(members):
            radius = sc.depot_spacing_km if len(members) > 1 else 0.0
            angle = phase + 2 * math.pi * k / len(members)
            rows.append(
                {
                    "id": f"N{number + 1:02d}",
                    "city": city + 1,
                    "x": cx + radius * math.cos(angle),
                    "y": radius * math.sin(angle),
                }
            )
    return pd.DataFrame(rows)


def synthetic_network(template: pd.DataFrame, params: Params) -> SyntheticNetwork:
    """Cada nave recibe su parte de los contenedores reales copiando ubicaciones de Jerez, giradas y con ruido
    (S-28); después cada contenedor se asigna a la nave más cercana (S-29)."""
    sc = params.scale
    rng = np.random.default_rng(sc.seed)
    depots = _depots(params, rng)
    rows: list[dict[str, Any]] = []
    for waste in WASTES:
        pool = template[template["tipo"] == waste].reset_index(drop=True)
        shares = np.array_split(np.arange(sc.containers[waste]), sc.depots)
        for depot, share in zip(depots.itertuples(), shares, strict=True):
            theta = rng.uniform(0, 2 * math.pi)
            cos, sin = math.cos(theta), math.sin(theta)
            picks = pool.iloc[rng.integers(0, len(pool), size=len(share))]
            noise = rng.normal(0, sc.jitter_km, size=(len(share), 2))
            dx, dy = picks["dx"].to_numpy(dtype=float), picks["dy"].to_numpy(dtype=float)
            x0, y0 = float(depot.x), float(depot.y)  # type: ignore[arg-type]
            for j, (row, (ex, ey)) in enumerate(zip(picks.itertuples(), noise, strict=True), start=1):
                k = j - 1
                rows.append(
                    {
                        "id": f"{depot.id}-{waste}-{j:03d}",
                        "tipo": waste,
                        "barrio": f"{depot.id} · {row.barrio}",
                        "zona_restringida": bool(row.zona_restringida),
                        "x": x0 + cos * dx[k] - sin * dy[k] + ex,
                        "y": y0 + sin * dx[k] + cos * dy[k] + ey,
                        "home": depot.id,
                    }
                )
    containers = pd.DataFrame(rows)
    gaps = np.hypot(
        containers["x"].to_numpy()[:, None] - depots["x"].to_numpy()[None, :],
        containers["y"].to_numpy()[:, None] - depots["y"].to_numpy()[None, :],
    )
    containers["depot"] = depots["id"].to_numpy()[gaps.argmin(axis=1)]
    return SyntheticNetwork(depots=depots, containers=containers)


def distance_matrix(depot_xy: tuple[float, float], points: pd.DataFrame, params: Params) -> pd.DataFrame:
    """Matriz en km con la nave como `operations.depot_id`: línea recta × factor de rodeo del enunciado."""
    ids = [params.operations.depot_id, *points["id"]]
    x = np.array([depot_xy[0], *points["x"]])
    y = np.array([depot_xy[1], *points["y"]])
    km = np.hypot(x[:, None] - x[None, :], y[:, None] - y[None, :]) * params.scale.detour_factor
    return pd.DataFrame(np.round(km, 3), index=ids, columns=ids)


def _nodes(
    points: pd.DataFrame, waste: Waste, params: Params, rng: np.random.Generator, *, mandatory: bool
) -> list[Node]:
    wp = params.waste[waste]
    loads = rng.uniform(*LOAD_SHARE, size=len(points)) * wp.container_capacity_kg
    return [
        Node(
            id=str(row.id),
            barrio=str(row.barrio),
            restricted=bool(row.zona_restringida),
            load_kg=round(float(load), 1),
            mandatory=mandatory,
            penalty_eur=wp.overflow_cost_eur,
        )
        for row, load in zip(points.itertuples(), loads, strict=True)
    ]


def depot_problems(
    network: SyntheticNetwork, daily_share: Mapping[Waste, float], params: Params
) -> list[tuple[str, RoutingProblem]]:
    """Un VRP por nave y residuo con la fracción de contenedores que eligió el plan del 23-nov (S-28)."""
    rng = np.random.default_rng(params.scale.seed + 1)
    problems = []
    for depot in network.depots.itertuples():
        mine = network.containers[network.containers["depot"] == depot.id]
        for waste in WASTES:
            pool = mine[mine["tipo"] == waste]
            n = round(daily_share[waste] * len(pool))
            if n == 0:
                continue
            picks = pool.iloc[np.sort(rng.choice(len(pool), size=n, replace=False))]
            distances = distance_matrix((float(depot.x), float(depot.y)), picks, params)  # type: ignore[arg-type]
            nodes = _nodes(picks, waste, params, rng, mandatory=True)
            problems.append((str(depot.id), RoutingProblem(waste, nodes, distances, params)))
    return problems


def curve_problem(template: pd.DataFrame, n: int, params: Params) -> RoutingProblem:
    """n candidatos de textil alrededor de una sola nave, todos opcionales con el desborde como premio: mide
    cómo crece el tiempo de OR-Tools si no se descompone."""
    rng = np.random.default_rng(params.scale.seed + 1000 + n)
    pool = template[template["tipo"] == "TEX"].reset_index(drop=True)
    picks = pool.iloc[rng.integers(0, len(pool), size=n)].reset_index(drop=True)
    noise = rng.normal(0, params.scale.jitter_km, size=(n, 2))
    points = pd.DataFrame(
        {
            "id": [f"C-{j:03d}" for j in range(1, n + 1)],
            "barrio": picks["barrio"],
            "zona_restringida": picks["zona_restringida"],
            "x": picks["dx"] + noise[:, 0],
            "y": picks["dy"] + noise[:, 1],
        }
    )
    distances = distance_matrix((0.0, 0.0), points, params)
    return RoutingProblem("TEX", _nodes(points, "TEX", params, rng, mandatory=True), distances, params)


def timed_solve(problem: RoutingProblem) -> tuple[RoutingSolution, float]:
    # incluye construir el modelo en Python, que con cientos de nodos pesa tanto como la búsqueda
    started = time.perf_counter()
    solution = solve_ortools(problem)
    return solution, time.perf_counter() - started


def _violations(problem: RoutingProblem, solution: RoutingSolution, date: dt.date) -> list[str]:
    plan = build_daily_plan(problem, solution, "S1", date, params_hash="scale")
    info = {node.id: ContainerInfo(waste=problem.waste, restricted=node.restricted) for node in problem.nodes}
    return validate_plan(plan, problem.distances, info, problem.params).violations


def _instance_row(
    depot: str, problem: RoutingProblem, solution: RoutingSolution, seconds: float
) -> dict[str, Any]:
    plan = build_daily_plan(problem, solution, "S1", problem.params.planning.date, params_hash="scale")
    return {
        "depot": depot,
        "waste": problem.waste,
        "candidates": len(problem.nodes),
        "visited": plan.kpis.n_containers,
        "postponed": len(plan.postponed),
        "trips": len(plan.trips),
        "km": round(plan.kpis.km, 2),
        "end_min": plan.kpis.end_min,
        "cost_eur": plan.kpis.cost_eur,
        "seconds": round(seconds, 3),
        "violations": _violations(problem, solution, problem.params.planning.date),
    }


def _network_summary(network: SyntheticNetwork) -> dict[str, Any]:
    per_depot = network.containers.groupby("depot").size()
    return {
        "depots": len(network.depots),
        "cities": int(network.depots["city"].nunique()),
        "containers": {w: int((network.containers["tipo"] == w).sum()) for w in WASTES},
        "containers_total": len(network.containers),
        "per_depot_min": int(per_depot.min()),
        "per_depot_median": float(per_depot.median()),
        "per_depot_max": int(per_depot.max()),
        "reassigned": int((network.containers["home"] != network.containers["depot"]).sum()),
    }


def run_scale_benchmark(
    template: pd.DataFrame, daily_share: Mapping[Waste, float], params: Params
) -> dict[str, Any]:
    """Un día de la red sintética nave a nave y la curva de un solo VRP; todo pasa por validate_plan."""
    network = synthetic_network(template, params)
    rows = []
    for depot, problem in depot_problems(network, daily_share, params):
        solution, seconds = timed_solve(problem)
        rows.append(_instance_row(depot, problem, solution, seconds))
    curve = []
    for n in params.scale.curve_sizes:
        problem = curve_problem(template, n, params)
        solution, seconds = timed_solve(problem)
        row = _instance_row("curva", problem, solution, seconds)
        # el límite se aplica a cada intento de OR-Tools: con reintento el total puede pasar de time_limit_s
        curve.append({**row, "hit_time_limit": seconds >= params.solver.time_limit_s})
    times = [float(r["seconds"]) for r in rows]
    by_depot = pd.DataFrame(rows).groupby("depot")["seconds"].sum()
    return {
        "network": _network_summary(network),
        "daily_share": {w: round(v, 4) for w, v in daily_share.items()},
        "instances": rows,
        "curve": curve,
        "summary": {
            "instances": len(rows),
            "candidates": sum(r["candidates"] for r in rows),
            "visited": sum(r["visited"] for r in rows),
            "postponed": sum(r["postponed"] for r in rows),
            "max_candidates": max(r["candidates"] for r in rows),
            "all_valid": all(not r["violations"] for r in rows + curve),
            "serial_s": round(sum(times), 2),
            "median_instance_s": round(statistics.median(times), 3),
            "max_instance_s": round(max(times), 3),
            # cada nave planifica sola: en paralelo el día tarda lo que su nave más lenta
            "max_depot_s": round(float(by_depot.max()), 3),
            "curve_max_without_postponing": max(
                (c["candidates"] for c in curve if not c["postponed"]), default=0
            ),
            "curve_first_time_limit": min(
                (c["candidates"] for c in curve if c["hit_time_limit"]), default=None
            ),
        },
    }
