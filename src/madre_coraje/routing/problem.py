"""Instancia del VRP multiviaje con premios y su paso a DailyPlan (docs/report §Modelo matemático)."""

from __future__ import annotations

import datetime as dt
import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field

import pandas as pd

from madre_coraje.contracts import DailyPlan, Kpis, PlanContext, Scenario, Stop, Trip, Waste
from madre_coraje.params import Params

MANDATORY_PENALTY_EUR = 1_000_000.0


@dataclass(frozen=True)
class Node:
    """Contenedor candidato. `load_kg` es la carga para la capacidad (ec. @eq-capacity); la hoja de ruta
    muestra `expected_kg_at(llegada)`, que nunca la supera."""

    id: str
    barrio: str
    restricted: bool
    load_kg: float
    penalty_eur: float = MANDATORY_PENALTY_EUR
    mandatory: bool = True
    urgency: float = 1.0
    level_kg: float | None = None
    rate_kg_per_min: float = 0.0
    reference_min: float = 360.0
    capacity_kg: float = math.inf

    def expected_kg_at(self, arrival_min: float) -> float:
        if self.level_kg is None:
            return self.load_kg
        grown = self.level_kg + self.rate_kg_per_min * max(arrival_min - self.reference_min, 0.0)
        return min(grown, self.capacity_kg, self.load_kg)

    @property
    def drop_penalty_eur(self) -> float:
        # Obligatorios: penalización enorme + urgencia, para que si no cabe todo se aplace el menos urgente.
        if self.mandatory:
            return MANDATORY_PENALTY_EUR * (1 + self.urgency)
        return self.penalty_eur


@dataclass(frozen=True)
class RoutingProblem:
    waste: Waste
    nodes: Sequence[Node]
    distances: pd.DataFrame
    params: Params
    max_trips: int | None = None

    @property
    def depot(self) -> str:
        return self.params.operations.depot_id

    @property
    def trips_bound(self) -> int:
        if self.max_trips is not None:
            return self.max_trips
        total = sum(node.load_kg for node in self.nodes)
        return max(1, min(6, math.ceil(total / self.params.waste[self.waste].vehicle_capacity_kg) + 2))

    def km(self, origin: str, destination: str) -> float:
        return float(self.distances[destination].loc[origin])

    def travel_min(self, origin: str, destination: str) -> float:
        return self.km(origin, destination) / self.params.operations.speed_kmh * 60


@dataclass(frozen=True)
class RoutingSolution:
    trips: list[list[str]]
    dropped: list[str]
    solver: str
    objective_eur: float
    wall_time_s: float
    stopped_by_time: bool = False
    extra: Mapping[str, float] = field(default_factory=dict)


def build_daily_plan(
    problem: RoutingProblem,
    solution: RoutingSolution,
    scenario: Scenario,
    date: dt.date,
    *,
    params_hash: str,
    expected_overflows: float = 0.0,
) -> DailyPlan:
    """Recalcula horas, kg y km sin esperas: cada viaje sale cuando termina la descarga del anterior."""
    ops, wp = problem.params.operations, problem.params.waste[problem.waste]
    by_id = {node.id: node for node in problem.nodes}
    clock = float(ops.shift_start_min)
    trips: list[Trip] = []
    for sequence in (seq for seq in solution.trips if seq):
        start, position, km, stops = clock, problem.depot, 0.0, []
        for order, cid in enumerate(sequence, start=1):
            km += problem.km(position, cid)
            clock += problem.travel_min(position, cid)
            node = by_id[cid]
            stops.append(
                Stop(
                    order=order,
                    container_id=cid,
                    barrio=node.barrio,
                    arrival_min=clock,
                    expected_kg=round(node.expected_kg_at(clock), 2),
                )
            )
            clock += wp.service_time_min
            position = cid
        km += problem.km(position, problem.depot)
        clock += problem.travel_min(position, problem.depot) + wp.unload_time_min
        trips.append(
            Trip(
                index=len(trips) + 1,
                stops=stops,
                km=km,
                load_kg=sum(s.expected_kg for s in stops),
                start_min=start,
                end_min=clock,
            )
        )
    km_total = sum(t.km for t in trips)
    end = clock if trips else None
    route_cost = km_total * wp.cost_per_km_eur
    # S-11: el conductor cobra el tiempo trabajado, de las 08:00 al fin de la última descarga
    driver_cost = ((end - ops.shift_start_min) / 60 * ops.driver_cost_eur_per_hour) if end else 0.0
    urgency = {node.id: node.urgency for node in problem.nodes}
    postponed = sorted((cid for cid in solution.dropped if by_id[cid].mandatory), key=lambda c: -urgency[c])
    return DailyPlan(
        scenario=scenario,
        waste=problem.waste,
        date=date,
        trips=trips,
        postponed=postponed,
        kpis=Kpis(
            n_containers=sum(len(t.stops) for t in trips),
            kg=round(sum(t.load_kg for t in trips), 2),
            km=round(km_total, 3),
            end_min=end,
            # el total es la suma de las dos partes publicadas, al céntimo
            cost_eur=round(round(route_cost, 2) + round(driver_cost, 2), 2),
            route_cost_eur=round(route_cost, 2),
            driver_cost_eur=round(driver_cost, 2),
            expected_overflows=round(expected_overflows, 3),
        ),
        solver=solution.solver,
        params_hash=params_hash,
        context=PlanContext(
            vehicle=wp.vehicle_name,
            vehicle_capacity_kg=wp.vehicle_capacity_kg,
            service_min=wp.service_time_min,
            unload_min=wp.unload_time_min,
            shift_start_min=ops.shift_start_min,
            shift_end_min=ops.shift_end_min,
            restricted_end_min=ops.restricted_end_min,
            reading_time=problem.params.planning.sensor_reading_time,
            next_opportunity=problem.params.planning.next_opportunity[problem.waste],
        ),
    )
