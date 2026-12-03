from __future__ import annotations

from datetime import date

import pandas as pd

from madre_coraje.contracts import DailyPlan, Kpis, Stop, Trip, Waste
from madre_coraje.params import Params


def build_plan(
    waste: Waste,
    sequences: list[list[tuple[str, float]]],
    distances: pd.DataFrame,
    barrios: dict[str, str],
    params: Params,
    postponed: list[str] | None = None,
) -> DailyPlan:
    ops, wp = params.operations, params.waste[waste]
    clock = float(ops.shift_start_min)
    trips: list[Trip] = []
    total_km = 0.0
    for t_index, sequence in enumerate(sequences, start=1):
        start, pos, km, stops = clock, ops.depot_id, 0.0, []
        for order, (cid, kg) in enumerate(sequence, start=1):
            leg = float(distances.at[pos, cid])
            km += leg
            clock += leg / ops.speed_kmh * 60
            stops.append(
                Stop(
                    order=order,
                    container_id=cid,
                    barrio=barrios[cid],
                    arrival_min=clock,
                    expected_kg=kg,
                )
            )
            clock += wp.service_time_min
            pos = cid
        back = float(distances.at[pos, ops.depot_id])
        km += back
        clock += back / ops.speed_kmh * 60 + wp.unload_time_min
        total_km += km
        trips.append(
            Trip(
                index=t_index,
                stops=stops,
                km=km,
                load_kg=sum(s.expected_kg for s in stops),
                start_min=start,
                end_min=clock,
            )
        )
    kg = sum(t.load_kg for t in trips)
    return DailyPlan(
        scenario="S1",
        waste=waste,
        date=date(2026, 11, 23),
        trips=trips,
        postponed=postponed or [],
        kpis=Kpis(
            n_containers=sum(len(t.stops) for t in trips),
            kg=kg,
            km=total_km,
            end_min=clock if trips else None,
            cost_eur=0,
            route_cost_eur=0,
            driver_cost_eur=0,
            expected_overflows=0,
        ),
        solver="test",
        params_hash="test",
    )
