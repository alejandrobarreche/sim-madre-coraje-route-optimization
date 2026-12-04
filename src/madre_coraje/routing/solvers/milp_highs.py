"""Formulación exacta (ecs. @eq-obj a @eq-sym) resuelta con HiGHS. Solo para instancias pequeñas: sirve de
referencia para medir el gap de OR-Tools y justificar la heurística (ADR-0003)."""

from __future__ import annotations

import time
from dataclasses import dataclass
from itertools import product
from typing import Any

import highspy

from madre_coraje.routing.problem import RoutingProblem, RoutingSolution

BIN = highspy.HighsVarType.kInteger
ONE = 0.5  # umbral para leer una binaria de la solución
FEASIBLE = 2  # HiGHS: primal_solution_status = 2 → hay solución factible


@dataclass
class _Data:
    ids: list[str]
    tau: list[list[float]]
    trips: range
    customers: range
    every: range
    t0: float
    t1: float
    tc: float
    service: float
    unload: float
    big_m: float
    eur_min: float


@dataclass
class _Vars:
    x: dict[tuple[int, int, int], Any]
    y: dict[tuple[int, int], Any]
    z: dict[int, Any]
    w: dict[int, Any]
    a: dict[int, Any]
    start: dict[int, Any]
    end: dict[int, Any]


def _data(problem: RoutingProblem) -> _Data:
    ops, waste = problem.params.operations, problem.params.waste[problem.waste]
    ids = [problem.depot, *[node.id for node in problem.nodes]]
    tau = [[problem.travel_min(a, b) for b in ids] for a in ids]
    t0, t1 = float(ops.shift_start_min), float(ops.shift_end_min)
    return _Data(
        ids=ids,
        tau=tau,
        trips=range(problem.trips_bound),
        customers=range(1, len(ids)),
        every=range(len(ids)),
        t0=t0,
        t1=t1,
        tc=float(ops.restricted_end_min),
        service=waste.service_time_min,
        unload=waste.unload_time_min,
        big_m=(t1 - t0) + max(max(row) for row in tau) + waste.service_time_min + waste.unload_time_min,
        eur_min=ops.driver_cost_eur_per_hour / 60,
    )


def _variables(h: Any, problem: RoutingProblem, d: _Data) -> _Vars:
    cost_km = problem.params.waste[problem.waste].cost_per_km_eur
    nodes = problem.nodes
    arcs = [(i, j, k) for i, j, k in product(d.every, d.every, d.trips) if i != j]
    return _Vars(
        x={
            (i, j, k): h.addVariable(
                0, 1, problem.km(d.ids[i], d.ids[j]) * cost_km + d.tau[i][j] * d.eur_min, BIN
            )
            for i, j, k in arcs
        },  # ec. @eq-obj
        y={(i, k): h.addVariable(0, 1, d.service * d.eur_min, BIN) for i, k in product(d.customers, d.trips)},
        # ec. @eq-assign: un obligatorio no se puede aplazar (z = 0)
        z={
            i: h.addVariable(0, 0 if nodes[i - 1].mandatory else 1, nodes[i - 1].penalty_eur, BIN)
            for i in d.customers
        },
        w={k: h.addVariable(0, 1, d.unload * d.eur_min, BIN) for k in d.trips},
        a={i: h.addVariable(d.t0, d.t1) for i in d.customers},
        start={k: h.addVariable(d.t0, d.t1) for k in d.trips},
        end={k: h.addVariable(d.t0, d.t1) for k in d.trips},  # ec. @eq-shift
    )


def _node_constraints(h: Any, problem: RoutingProblem, d: _Data, v: _Vars) -> None:
    for i in d.customers:
        h.addConstr(sum(v.y[i, k] for k in d.trips) + v.z[i] == 1)  # ec. @eq-assign
        if problem.nodes[i - 1].restricted:
            h.addConstr(v.a[i] <= d.tc)  # ec. @eq-window, S-07
        for k in d.trips:
            h.addConstr(sum(v.x[i, j, k] for j in d.every if j != i) == v.y[i, k])  # ec. @eq-flow
            h.addConstr(sum(v.x[j, i, k] for j in d.every if j != i) == v.y[i, k])
        for j in d.customers:
            if i == j:
                continue
            for k in d.trips:  # ec. @eq-time
                h.addConstr(v.a[j] >= v.a[i] + d.service + d.tau[i][j] - d.big_m * (1 - v.x[i, j, k]))


def _trip_constraints(h: Any, problem: RoutingProblem, d: _Data, v: _Vars) -> None:
    capacity = problem.params.waste[problem.waste].vehicle_capacity_kg
    for k in d.trips:
        h.addConstr(sum(v.x[0, j, k] for j in d.customers) == v.w[k])
        h.addConstr(sum(v.x[j, 0, k] for j in d.customers) == v.w[k])
        load = sum(problem.nodes[i - 1].load_kg * v.y[i, k] for i in d.customers)
        h.addConstr(load <= capacity * v.w[k])  # ec. @eq-capacity
        h.addConstr(v.end[k] >= v.start[k])
        for j in d.customers:
            h.addConstr(v.a[j] >= v.start[k] + d.tau[0][j] - d.big_m * (1 - v.x[0, j, k]))  # ec. @eq-time
            back = v.a[j] + d.service + d.tau[j][0] + d.unload - d.big_m * (1 - v.x[j, 0, k])
            h.addConstr(v.end[k] >= back)  # ec. @eq-return
        if k + 1 in d.trips:
            h.addConstr(v.start[k + 1] >= v.end[k])  # ec. @eq-chain
            h.addConstr(v.w[k + 1] <= v.w[k])  # ec. @eq-sym
    h.addConstr(v.start[0] == d.t0)


def _routes(h: Any, d: _Data, v: _Vars) -> list[list[str]]:
    def used(var: Any) -> bool:
        return bool(h.val(var) > ONE)

    routes: list[list[str]] = []
    for k in d.trips:
        if not used(v.w[k]):
            continue
        sequence, current = [], 0
        while True:
            current = next(j for j in d.every if j != current and used(v.x[current, j, k]))
            if current == 0:
                break
            sequence.append(d.ids[current])
        routes.append(sequence)
    return routes


def solve_milp(problem: RoutingProblem, time_limit_s: float) -> RoutingSolution:
    d = _data(problem)
    h: Any = highspy.Highs()  # type: ignore[no-untyped-call]
    h.setOptionValue("output_flag", False)
    h.setOptionValue("time_limit", float(time_limit_s))
    h.setOptionValue("threads", 1)
    v = _variables(h, problem, d)
    _node_constraints(h, problem, d, v)
    _trip_constraints(h, problem, d, v)

    started = time.perf_counter()
    h.run()
    elapsed = time.perf_counter() - started
    info, status = h.getInfo(), h.getModelStatus()
    if info.primal_solution_status != FEASIBLE:
        raise RuntimeError(f"HiGHS sin solución factible: {h.modelStatusToString(status)}")
    optimal = status == highspy.HighsModelStatus.kOptimal
    return RoutingSolution(
        trips=_routes(h, d, v),
        dropped=[problem.nodes[i - 1].id for i in d.customers if h.val(v.z[i]) > ONE],
        solver="milp-highs" + ("" if optimal else " (límite de tiempo)"),
        objective_eur=float(info.objective_function_value),
        wall_time_s=round(elapsed, 3),
        stopped_by_time=not optimal,
        extra={"bound_eur": float(info.mip_dual_bound), "mip_gap": float(info.mip_gap)},
    )
