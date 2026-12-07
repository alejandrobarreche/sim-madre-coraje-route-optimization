"""Simulación de las tres políticas sobre los depósitos reales de las 8 semanas con sensores (S-23)."""

from __future__ import annotations

import dataclasses
import datetime as dt
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

import numpy as np
import pandas as pd

from madre_coraje.contracts import DailyPlan, Waste
from madre_coraje.economics.fixed_routes import reconstruct_day
from madre_coraje.estimation.fill_model import FillModel
from madre_coraje.estimation.plan_rule import model_selection
from madre_coraje.params import Params
from madre_coraje.planning import plan_day
from madre_coraje.selection.rule import at_minute, sensor_selection
from madre_coraje.selection.sensors import (
    DAY,
    SATURATED_PCT,
    SensorFillModel,
    daily_grid,
    emptying_starts,
    fit_sensor_model,
    weekday_days,
)

FULL_PCT = 100.0
MINUTES_PER_DAY = 24 * 60
POLICIES = ("fixed", "S1", "S2")


@dataclass(frozen=True)
class Deposits:
    """Nivel real a las 06:00 del primer día y lo depositado (puntos de %) en cada intervalo de 24 h.

    `pct.loc[d]` es lo que entra entre las 06:00 de d y las 06:00 de d + 1."""

    initial_pct: pd.Series
    pct: pd.DataFrame
    from_rate: pd.DataFrame


def reconstruct_deposits(
    readings: pd.DataFrame, containers: pd.DataFrame, params: Params, start: dt.date, end: dt.date
) -> Deposits:
    """Depósitos diarios de cada contenedor a partir de las diferencias de lecturas (S-23).

    Dentro de un tramo entre vaciados, la diferencia de dos lecturas es lo depositado; su suma se compensa,
    así que el error del sensor no se acumula. Donde no hay diferencia útil (lectura ausente en un extremo
    del tramo, vaciado histórico en el intervalo o lectura al 100 %) se usa el ritmo de S-10."""
    reading_time = pd.Timedelta(params.planning.sensor_reading_time + ":00")
    last = pd.Timestamp(end) + DAY + reading_time
    model = fit_sensor_model(readings, containers, last, params)
    sm = params.sensor_model
    threshold = (
        sm.drop_threshold_sigmas * np.sqrt(2) * params.sensors.accuracy_pct_points / sm.noise_coverage_sigmas
    )
    days = pd.date_range(pd.Timestamp(start), pd.Timestamp(end) + DAY, freq="D")
    grid = daily_grid(readings, last).reindex(days)
    ids = list(containers.loc[containers["tipo"].isin(("TEX", "ACE")), "id"])
    deposits = np.zeros((len(days) - 1, len(ids)))
    from_rate = np.zeros((len(days) - 1, len(ids)), dtype=bool)
    initial = pd.Series(index=ids, dtype=float)
    for j, cid in enumerate(ids):
        levels = grid[cid].to_numpy(dtype=float)
        starts = emptying_starts(levels, threshold)
        known = _interpolate_within_segments(levels, starts)
        waste = str(model.states.at[cid, "tipo"])
        rate = float(model.states["rate_pct_day"].loc[cid])
        initial[cid] = known[0] if not np.isnan(known[0]) else 0.0
        for k in range(1, len(days)):
            a, b = known[k - 1], known[k]
            usable = (
                not starts[k]
                and not np.isnan(a)
                and not np.isnan(b)
                and a < SATURATED_PCT
                and b < SATURATED_PCT
            )
            t0, t1 = days[k - 1] + reading_time, days[k] + reading_time
            deposits[k - 1, j] = (
                b - a if usable else rate * weekday_days(model.weekday_factors[waste], t0, t1)
            )
            from_rate[k - 1, j] = not usable
    index = days[:-1]
    return Deposits(
        initial.clip(0.0, FULL_PCT),
        pd.DataFrame(deposits, index=index, columns=ids),
        pd.DataFrame(from_rate, index=index, columns=ids),
    )


def _interpolate_within_segments(levels: np.ndarray, starts: np.ndarray) -> np.ndarray:
    """Rellena lecturas ausentes por interpolación lineal sin cruzar un vaciado ni una lectura al 100 %."""
    out = levels.copy()
    segment = np.cumsum(starts)
    for seg in np.unique(segment):
        idx = np.flatnonzero(segment == seg)
        values = levels[idx]
        ok = ~np.isnan(values) & (values < SATURATED_PCT)
        if ok.sum() < 2:  # noqa: PLR2004
            continue
        inside = (idx >= idx[ok][0]) & (idx <= idx[ok][-1]) & np.isnan(values)
        out[idx[inside]] = np.interp(idx[inside], idx[ok], values[ok])
    return out


@dataclass
class Truth:
    """Nivel real de cada contenedor bajo una política: se vacía cuando esa política lo visita."""

    level_pct: pd.Series
    capacity_kg: pd.Series
    overflowing: pd.Series = field(init=False)

    def __post_init__(self) -> None:
        self.level_pct = self.level_pct.astype(float).copy()
        self.overflowing = self.level_pct >= FULL_PCT

    def advance(self, deposit_pct: pd.Series, visits: dict[str, float]) -> tuple[dict[str, float], int]:
        """Pasa 24 h desde las 06:00: vacía los visitados a su hora de llegada y cuenta desbordes nuevos.

        Lo depositado en el día se reparte uniformemente; lo que entra antes de la llegada se recoge.
        Un desborde es un episodio: cuenta una vez hasta que el contenedor se vacía (S-23)."""
        collected: dict[str, float] = {}
        new_overflows = 0
        for cid in self.level_pct.index:
            dep = float(deposit_pct[cid])
            level = float(self.level_pct[cid])
            if cid in visits:
                frac = min(max((visits[cid] - 6 * 60) / MINUTES_PER_DAY, 0.0), 1.0)
                before = max(level + frac * dep, 0.0)
                if before >= FULL_PCT and not self.overflowing[cid]:
                    new_overflows += 1
                collected[cid] = min(before, FULL_PCT) / 100 * float(self.capacity_kg[cid])
                level, overflowing = max((1 - frac) * dep, 0.0), False
            else:
                level, overflowing = max(level + dep, 0.0), bool(self.overflowing[cid])
            if level >= FULL_PCT and not overflowing:
                new_overflows += 1
                overflowing = True
            self.level_pct[cid] = min(level, FULL_PCT)
            self.overflowing[cid] = overflowing
        return collected, new_overflows


def params_for_day(params: Params, day: dt.date) -> Params:
    """Los parámetros con la fecha de planificación y la siguiente oportunidad de `day`."""
    nxt = {
        w: next_route_day(day, params.planning.dynamic_weekdays[w]) for w in params.planning.dynamic_weekdays
    }
    planning = params.planning.model_copy(update={"date": day, "next_opportunity": nxt})
    return params.model_copy(update={"planning": planning})


def next_route_day(day: dt.date, weekdays: list[int]) -> dt.date:
    cursor = day + dt.timedelta(days=1)
    while cursor.weekday() not in weekdays:
        cursor += dt.timedelta(days=1)
    return cursor


def with_synthetic_levels(
    model: SensorFillModel, reading_pct: pd.Series, reading_day: pd.Series
) -> SensorFillModel:
    """El modelo de sensores con el nivel de la lectura simulada en lugar de la histórica (S-23).

    El ritmo, el efecto del día y la variabilidad siguen saliendo de las lecturas reales: los depósitos son
    los mismos; solo cambia cuándo se vació el contenedor. Si falta la lectura de hoy se proyecta la última,
    como en S-10."""
    states = model.states.copy()
    at = model.at
    sigma = model.measurement_sd_pct
    days_old = ((at.normalize() - pd.DatetimeIndex(reading_day.reindex(states.index))) / DAY).to_numpy()
    level, sd, source = [], [], []
    for k, (cid, row) in enumerate(states.iterrows()):
        old = int(days_old[k])
        base = float(reading_pct.loc[str(cid)])
        if old == 0:
            level.append(min(base, FULL_PCT))
            sd.append(sigma)
            source.append("reading")
        else:
            since = at - pd.Timedelta(days=old)
            grown = model.accumulation_pct(str(cid), since, at)
            waste = str(row["tipo"])
            sd.append(
                float(
                    np.sqrt(
                        sigma**2
                        + (old * row["rate_se_pct_day"]) ** 2
                        + old * model.process_sd_pct[waste] ** 2
                    )
                )
            )
            level.append(min(base + grown, FULL_PCT))
            source.append("imputed")
    states["level_pct"] = level
    states["level_sd_pct"] = sd
    states["level_source"] = source
    states["stale_days"] = days_old.astype(int)
    states["saturated"] = states["level_pct"] >= SATURATED_PCT
    return dataclasses.replace(model, states=states)


@dataclass
class BacktestInputs:
    params: Params
    containers: pd.DataFrame
    distances: pd.DataFrame
    readings: pd.DataFrame
    history: pd.DataFrame
    fill_model: FillModel
    deposits: Deposits


Planner = Callable[[dt.date, Waste, Truth], DailyPlan | None]
PlannerFactory = Callable[["BacktestInputs"], Planner]


def _visits(plan: DailyPlan | None) -> dict[str, float]:
    if plan is None:
        return {}
    return {s.container_id: s.arrival_min for t in plan.trips for s in t.stops}


def fixed_planner(inputs: BacktestInputs) -> Planner:
    """Rutas fijas: los contenedores que se visitaron de verdad cada día, con su carga simulada."""
    history = inputs.history

    def plan(day: dt.date, waste: Waste, truth: Truth) -> DailyPlan | None:
        visits = history[(history["fecha"].dt.date == day) & (history["tipo"] == waste)]
        if visits.empty:
            return None
        info = inputs.containers.set_index("id")
        ids = visits["id"].tolist()
        level = truth.level_pct.reindex(ids).to_numpy()
        cap = truth.capacity_kg.reindex(ids).to_numpy()
        day_visits = pd.DataFrame(
            {
                "fecha": pd.Timestamp(day),
                "id": ids,
                "barrio": info.loc[ids, "barrio"].to_numpy(),
                "kg_estimado": np.minimum(level, FULL_PCT) / 100 * cap,
            }
        )
        return reconstruct_day(day_visits, waste, inputs.containers, inputs.distances, inputs.params)

    return plan


def s1_planner(inputs: BacktestInputs) -> Planner:
    """Escenario 1: lectura simulada (nivel real + error del sensor, 2 % ausentes) y regla de S-12."""
    params = inputs.params
    rng = np.random.default_rng(params.economics.sensor_noise_seed)
    sigma = params.sensors.accuracy_pct_points / params.sensor_model.noise_coverage_sigmas
    reading_time = params.planning.sensor_reading_time
    last_reading: dict[Waste, pd.Series] = {}
    last_day: dict[Waste, pd.Series] = {}

    def plan(day: dt.date, waste: Waste, truth: Truth) -> DailyPlan | None:
        at = pd.Timestamp(f"{day} {reading_time}")
        ids = truth.level_pct.index
        noisy = np.clip(truth.level_pct.to_numpy() + rng.normal(0.0, sigma, len(ids)), 0.0, FULL_PCT)
        arrived = rng.random(len(ids)) >= params.sensors.missing_reading_rate
        prev_r = last_reading.get(waste, pd.Series(noisy, index=ids))
        prev_d = last_day.get(waste, pd.Series(at.normalize(), index=ids))
        last_reading[waste] = pd.Series(np.where(arrived, noisy, prev_r.to_numpy()), index=ids)
        last_day[waste] = prev_d.where(~arrived, at.normalize())
        if day.weekday() not in params.planning.dynamic_weekdays[waste]:
            return None
        day_params = params_for_day(params, day)
        model = fit_sensor_model(inputs.readings, inputs.containers, at, day_params)
        model = dataclasses.replace(model, states=model.states.loc[model.states["tipo"] == waste])
        model = with_synthetic_levels(model, last_reading[waste], last_day[waste])
        selection = sensor_selection(model, day_params, waste)
        return _route(selection, day=day, waste=waste, params=day_params, inputs=inputs, scenario="S1")

    return plan


def s2_planner(inputs: BacktestInputs) -> Planner:
    """Escenario 2: modelo de llenado fijo al inicio; cada visita propia pasa a ser su último vaciado."""
    params = inputs.params
    anchor = pd.Timedelta(minutes=params.operations.shift_start_min)
    last_emptied = inputs.fill_model.last_emptied.copy()

    def plan(day: dt.date, waste: Waste, truth: Truth) -> DailyPlan | None:
        if day.weekday() not in params.planning.dynamic_weekdays[waste]:
            return None
        day_params = params_for_day(params, day)
        at = pd.Timestamp(f"{day} {params.planning.sensor_reading_time}")
        model = dataclasses.replace(inputs.fill_model, last_emptied=last_emptied.copy())
        horizon = at_minute(day_params.planning.next_opportunity[waste], params.operations.shift_end_min)
        shift_end = at_minute(at, params.operations.shift_end_min)
        selection = model_selection(model, day_params, waste, at=at, horizon=horizon, shift_end=shift_end)
        result = _route(selection, day=day, waste=waste, params=day_params, inputs=inputs, scenario="S2")
        for cid in _visits(result):
            last_emptied[cid] = pd.Timestamp(day) + anchor  # S-20: la visita se fecha a las 08:00
        return result

    return plan


def _route(
    selection: pd.DataFrame,
    *,
    day: dt.date,
    waste: Waste,
    params: Params,
    inputs: BacktestInputs,
    scenario: str,
) -> DailyPlan:
    result = plan_day(
        selection,
        inputs.containers,
        inputs.distances,
        params,
        waste=waste,
        scenario=scenario,  # type: ignore[arg-type]
        date=day,
        params_hash="backtest",
        fill_source="measured" if scenario == "S1" else "estimated",
    )
    return result.plan


def backtest_params(params: Params) -> Params:
    """Los parámetros con el límite de soluciones de la simulación (S-23): reproducible y más rápido."""
    solver = params.solver.model_copy(
        update={
            "solution_limit": params.economics.solution_limit,
            "time_limit_s": params.economics.time_limit_s,
        }
    )
    return params.model_copy(update={"solver": solver})


def run_backtest(inputs: BacktestInputs, planners: dict[str, PlannerFactory]) -> pd.DataFrame:
    """Un día por fila y política: visitas, km, coste, kg recogidos y desbordes reales con esa política.

    Cada residuo tiene su vehículo y su propio estado: el planificador se crea de nuevo para cada uno."""
    params, deposits = inputs.params, inputs.deposits
    capacity = inputs.containers.set_index("id")["capacidad_kg"].astype(float)
    tipo = inputs.containers.set_index("id")["tipo"]
    rows: list[dict[str, Any]] = []
    waste: Waste
    for waste in ("TEX", "ACE"):
        ids = [c for c in deposits.pct.columns if tipo[c] == waste]
        vehicle_cap = params.waste[waste].vehicle_capacity_kg
        for policy, factory in planners.items():
            planner = factory(inputs)
            truth = Truth(deposits.initial_pct[ids], capacity[ids])
            for day_ts in deposits.pct.index:
                day = day_ts.date()
                plan = planner(day, waste, truth)
                collected, overflows = truth.advance(deposits.pct.loc[day_ts, ids], _visits(plan))
                trip_loads = (
                    [sum(collected[s.container_id] for s in t.stops) for t in plan.trips] if plan else []
                )
                rows.append(
                    {
                        "policy": policy,
                        "tipo": waste,
                        "fecha": day,
                        "route_day": plan is not None and bool(plan.trips),
                        "visits": len(collected),
                        "trips": len(plan.trips) if plan else 0,
                        "km": plan.kpis.km if plan else 0.0,
                        "route_cost_eur": plan.kpis.route_cost_eur if plan else 0.0,
                        "driver_cost_eur": plan.kpis.driver_cost_eur if plan else 0.0,
                        "operating_cost_eur": plan.kpis.cost_eur if plan else 0.0,
                        "kg": sum(collected.values()),
                        "overflows": overflows,
                        "postponed": len(plan.postponed) if plan else 0,
                        "overloaded_trips": sum(load > vehicle_cap + 1e-6 for load in trip_loads),
                    }
                )
    return pd.DataFrame(rows)
