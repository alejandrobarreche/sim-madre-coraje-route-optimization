"""VRP multiviaje con premios y ventana de Centro en OR-Tools. Cada viaje es un «vehículo» y los viajes se
encadenan en el tiempo (ec. @eq-chain). Ecuaciones en docs/report/index.qmd §Modelo matemático."""

from __future__ import annotations

import dataclasses
import math
import time
from dataclasses import dataclass

from ortools.constraint_solver import pywrapcp, routing_enums_pb2

from madre_coraje.routing.problem import RoutingProblem, RoutingSolution

SECONDS = 60  # el tiempo se modela en segundos enteros para no perder precisión al redondear minutos
MILLI_EUR = 1000
KG_UNITS = 10  # décimas de kg


@dataclass
class _Model:
    ids: list[str]
    n_trips: int
    manager: pywrapcp.RoutingIndexManager
    routing: pywrapcp.RoutingModel
    callbacks: list[object]  # OR-Tools no guarda referencia a los callbacks de Python


def _leg_minutes(problem: RoutingProblem, ids: list[str], i: int, j: int) -> float:
    # salir de i incluye su vaciado; llegar a la base incluye la descarga (ec. @eq-time, @eq-return)
    if i == j == 0:
        return 0.0
    waste = problem.params.waste[problem.waste]
    service = waste.service_time_min if i else 0.0
    unload = waste.unload_time_min if j == 0 else 0.0
    return problem.travel_min(ids[i], ids[j]) + service + unload


def _build(problem: RoutingProblem) -> _Model:
    waste, ops = problem.params.waste[problem.waste], problem.params.operations
    ids = [problem.depot, *[node.id for node in problem.nodes]]
    n_trips = problem.trips_bound
    manager = pywrapcp.RoutingIndexManager(len(ids), n_trips, 0)
    routing = pywrapcp.RoutingModel(manager)
    legs = [[_leg_minutes(problem, ids, i, j) for j in range(len(ids))] for i in range(len(ids))]
    eur_per_min = ops.driver_cost_eur_per_hour / 60
    costs = [
        [
            round((problem.km(a, b) * waste.cost_per_km_eur + legs[i][j] * eur_per_min) * MILLI_EUR)
            for j, b in enumerate(ids)
        ]
        for i, a in enumerate(ids)
    ]  # ec. @eq-obj
    demand = [0, *[math.ceil(node.load_kg * KG_UNITS) for node in problem.nodes]]

    def to_node(index: int) -> int:
        return int(manager.IndexToNode(index))

    def time_cb(from_index: int, to_index: int) -> int:
        return round(legs[to_node(from_index)][to_node(to_index)] * SECONDS)

    def cost_cb(from_index: int, to_index: int) -> int:
        return costs[to_node(from_index)][to_node(to_index)]

    def demand_cb(from_index: int) -> int:
        return demand[to_node(from_index)]

    time_index = routing.RegisterTransitCallback(time_cb)
    routing.SetArcCostEvaluatorOfAllVehicles(routing.RegisterTransitCallback(cost_cb))
    capacity = [round(waste.vehicle_capacity_kg * KG_UNITS)] * n_trips  # ec. @eq-capacity
    routing.AddDimensionWithVehicleCapacity(
        routing.RegisterUnaryTransitCallback(demand_cb), 0, capacity, True, "load"
    )
    routing.AddDimension(time_index, 0, ops.shift_end_min * SECONDS, False, "time")
    model = _Model(ids, n_trips, manager, routing, [time_cb, cost_cb, demand_cb])
    _add_time_rules(problem, model)
    for position, node in enumerate(problem.nodes, start=1):
        routing.AddDisjunction(
            [manager.NodeToIndex(position)], round(node.drop_penalty_eur * MILLI_EUR)
        )  # @eq-assign
    return model


def _add_time_rules(problem: RoutingProblem, model: _Model) -> None:
    ops, routing = problem.params.operations, model.routing
    clock = routing.GetDimensionOrDie("time")
    start, end = ops.shift_start_min * SECONDS, ops.shift_end_min * SECONDS
    for k in range(model.n_trips):
        clock.CumulVar(routing.Start(k)).SetRange(start, end)
        clock.CumulVar(routing.End(k)).SetMax(end)  # ec. @eq-shift
        if k + 1 < model.n_trips:
            routing.solver().Add(
                clock.CumulVar(routing.End(k)) <= clock.CumulVar(routing.Start(k + 1))
            )  # @eq-chain
    clock.CumulVar(routing.Start(0)).SetValue(start)
    for position, node in enumerate(problem.nodes, start=1):
        if node.restricted:
            clock.CumulVar(model.manager.NodeToIndex(position)).SetMax(
                ops.restricted_end_min * SECONDS
            )  # @eq-window


def _trips(model: _Model, assignment: pywrapcp.Assignment) -> list[list[str]]:
    trips = []
    for k in range(model.n_trips):
        index, sequence = model.routing.Start(k), []
        while not model.routing.IsEnd(index):
            node = model.manager.IndexToNode(index)
            if node:
                sequence.append(model.ids[node])
            index = assignment.Value(model.routing.NextVar(index))
        if sequence:
            trips.append(sequence)
    return trips


FIRST_SOLUTION = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
# PATH_CHEAPEST_ARC puede arrancar con todo aplazado y la búsqueda local no salir de ahí cuando hay muchos
# obligatorios y ventana de Centro; la inserción paralela sí los mete (S-04)
FALLBACK_SOLUTION = routing_enums_pb2.FirstSolutionStrategy.PARALLEL_CHEAPEST_INSERTION


def _solve_with(problem: RoutingProblem, strategy: int) -> RoutingSolution:
    limits = problem.params.solver
    model = _build(problem)
    search = pywrapcp.DefaultRoutingSearchParameters()
    search.first_solution_strategy = strategy
    search.local_search_metaheuristic = routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    search.solution_limit = limits.solution_limit  # S-04
    search.time_limit.seconds = limits.time_limit_s

    started = time.perf_counter()
    assignment = model.routing.SolveWithParameters(search)
    elapsed = time.perf_counter() - started
    if assignment is None:
        raise RuntimeError(f"OR-Tools no encontró solución factible ({problem.waste})")
    trips = _trips(model, assignment)
    visited = {cid for trip in trips for cid in trip}
    return RoutingSolution(
        trips=trips,
        dropped=[node.id for node in problem.nodes if node.id not in visited],
        solver=f"ortools-gls (límite {limits.solution_limit} soluciones)",
        objective_eur=assignment.ObjectiveValue() / MILLI_EUR,
        wall_time_s=round(elapsed, 3),
        stopped_by_time=elapsed >= limits.time_limit_s,
    )


def solve_ortools(problem: RoutingProblem) -> RoutingSolution:
    """VRP con premios; si deja obligatorios fuera, reintenta con inserción y se queda el mejor (S-04)."""
    solution = _solve_with(problem, FIRST_SOLUTION)
    mandatory = {node.id for node in problem.nodes if node.mandatory}
    if not mandatory & set(solution.dropped):
        return solution
    retry = _solve_with(problem, FALLBACK_SOLUTION)
    best = retry if retry.objective_eur < solution.objective_eur else solution
    return dataclasses.replace(
        best,
        wall_time_s=round(solution.wall_time_s + retry.wall_time_s, 3),
        stopped_by_time=best.stopped_by_time,
    )
