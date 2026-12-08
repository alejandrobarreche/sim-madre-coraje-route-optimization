from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field

import pandas as pd

from madre_coraje.contracts import DailyPlan, Trip
from madre_coraje.params import Operations, Params, WasteParams

TIME_TOL_MIN = 1.0
KM_TOL = 0.01
KG_TOL = 0.01


@dataclass(frozen=True)
class ContainerInfo:
    waste: str
    restricted: bool


@dataclass
class ValidationReport:
    violations: list[str] = field(default_factory=list)
    recomputed_end_min: float | None = None
    recomputed_km: float = 0.0

    @property
    def ok(self) -> bool:
        return not self.violations


@dataclass
class _Context:
    plan: DailyPlan
    km: dict[str, dict[str, float]]
    containers: Mapping[str, ContainerInfo]
    ops: Operations
    waste: WasteParams
    report: ValidationReport
    seen: set[str] = field(default_factory=set)

    def fail(self, message: str) -> None:
        self.report.violations.append(message)

    def minutes(self, origin: str, destination: str) -> tuple[float, float]:
        leg = self.km[origin][destination]
        return leg, leg / self.ops.speed_kmh * 60


def validate_plan(
    plan: DailyPlan,
    distances: pd.DataFrame,
    containers: Mapping[str, ContainerInfo],
    params: Params,
) -> ValidationReport:
    ctx = _Context(
        plan=plan,
        km={
            str(k): {str(j): float(v) for j, v in row.items()}
            for k, row in distances.to_dict("index").items()
        },
        containers=containers,
        ops=params.operations,
        waste=params.waste[plan.waste],
        report=ValidationReport(),
    )
    if [trip.index for trip in plan.trips] != list(range(1, len(plan.trips) + 1)):
        ctx.fail("Los viajes no están numerados 1..n en orden")

    clock = float(ctx.ops.shift_start_min)
    for trip in plan.trips:
        clock = _check_trip(ctx, trip, clock)

    if plan.trips:
        ctx.report.recomputed_end_min = clock
        if clock > ctx.ops.shift_end_min + TIME_TOL_MIN:
            ctx.fail(f"Jornada: termina (descargado) a {clock:.0f} > {ctx.ops.shift_end_min}")
    _check_kpis(ctx)
    return ctx.report


def _check_trip(ctx: _Context, trip: Trip, clock: float) -> float:
    tag = f"viaje {trip.index}"
    if not trip.stops:
        ctx.fail(f"{tag}: viaje vacío")
        return clock
    if abs(trip.start_min - clock) > TIME_TOL_MIN:
        ctx.fail(f"{tag}: sale a {trip.start_min:.0f} y debería salir a {clock:.0f}")

    load = sum(stop.expected_kg for stop in trip.stops)
    if load > ctx.waste.vehicle_capacity_kg + KG_TOL:
        ctx.fail(f"{tag}: carga {load:.1f} kg > capacidad {ctx.waste.vehicle_capacity_kg:.0f} kg")
    if abs(load - trip.load_kg) > KG_TOL:
        ctx.fail(f"{tag}: load_kg declarado {trip.load_kg} ≠ suma {load:.2f}")

    position, trip_km = ctx.ops.depot_id, 0.0
    for expected_order, stop in enumerate(trip.stops, start=1):
        cid = stop.container_id
        if stop.order != expected_order:
            ctx.fail(f"{tag}: orden {stop.order} fuera de secuencia en {cid}")
        info = _check_container(ctx, tag, cid)
        if info is None:
            continue
        leg, travel = ctx.minutes(position, cid)
        trip_km += leg
        clock += travel
        if abs(stop.arrival_min - clock) > TIME_TOL_MIN:
            ctx.fail(f"{tag}: llegada a {cid} declarada {stop.arrival_min:.0f}, recalculada {clock:.0f}")
        # la ventana de Centro limita la llegada; el vaciado puede acabar después (S-07, ec. @eq-window)
        if info.restricted and clock > ctx.ops.restricted_end_min + TIME_TOL_MIN:
            ctx.fail(f"{tag}: {cid} (zona restringida) llega a {clock:.0f} > {ctx.ops.restricted_end_min}")
        clock += ctx.waste.service_time_min
        position = cid

    leg, travel = ctx.minutes(position, ctx.ops.depot_id)
    trip_km += leg
    clock += travel + ctx.waste.unload_time_min
    ctx.report.recomputed_km += trip_km
    if abs(trip_km - trip.km) > KM_TOL:
        ctx.fail(f"{tag}: km declarados {trip.km} ≠ recalculados {trip_km:.3f}")
    if abs(trip.end_min - clock) > TIME_TOL_MIN:
        ctx.fail(f"{tag}: fin declarado {trip.end_min:.0f}, recalculado {clock:.0f}")
    return clock


def _check_container(ctx: _Context, tag: str, cid: str) -> ContainerInfo | None:
    info = ctx.containers.get(cid)
    if info is None:
        ctx.fail(f"{tag}: contenedor desconocido {cid}")
        return None
    if info.waste != ctx.plan.waste:
        ctx.fail(f"{tag}: {cid} es {info.waste} en un plan {ctx.plan.waste}")
    if cid in ctx.seen:
        ctx.fail(f"{tag}: {cid} visitado más de una vez")
    ctx.seen.add(cid)
    return info


def _check_kpis(ctx: _Context) -> None:
    plan, kpis = ctx.plan, ctx.plan.kpis
    total_kg = sum(stop.expected_kg for trip in plan.trips for stop in trip.stops)
    if kpis.n_containers != len(ctx.seen):
        ctx.fail(f"KPI n_containers {kpis.n_containers} ≠ {len(ctx.seen)} visitados")
    if abs(kpis.km - ctx.report.recomputed_km) > KM_TOL * max(1, len(plan.trips)):
        ctx.fail(f"KPI km {kpis.km} ≠ recalculados {ctx.report.recomputed_km:.3f}")
    if abs(kpis.kg - total_kg) > KG_TOL:
        ctx.fail(f"KPI kg {kpis.kg} ≠ suma de paradas {total_kg:.2f}")
    overlap = ctx.seen & set(plan.postponed)
    if overlap:
        ctx.fail(f"Contenedores a la vez visitados y aplazados: {sorted(overlap)}")
