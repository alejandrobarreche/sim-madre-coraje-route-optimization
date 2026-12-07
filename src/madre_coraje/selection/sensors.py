from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from madre_coraje.params import Params

SATURATED_PCT = 99.95
DAY = pd.Timedelta(days=1)


def readings_until(readings: pd.DataFrame, at: pd.Timestamp) -> pd.DataFrame:
    return readings[readings["fecha_hora"] <= at]


def latest_fill(readings: pd.DataFrame, at: pd.Timestamp) -> pd.DataFrame:
    """Última lectura válida por contenedor hasta `at`; `stale_days` > 0 si falta la del día."""
    valid = readings_until(readings, at).dropna(subset=["nivel_pct"])
    latest = valid.sort_values("fecha_hora").groupby("id").tail(1).set_index("id")
    latest["stale_days"] = (at.normalize() - latest["fecha_hora"].dt.normalize()).dt.days
    return latest[["tipo", "fecha_hora", "nivel_pct", "stale_days"]]


@dataclass(frozen=True)
class SensorFillModel:
    """Estado de cada contenedor a la hora de planificar, estimado solo con lecturas hasta entonces (S-10)."""

    at: pd.Timestamp
    states: pd.DataFrame
    weekday_factors: dict[str, np.ndarray]
    process_sd_pct: dict[str, float]
    measurement_sd_pct: float

    def accumulation_pct(self, cid: str, start: pd.Timestamp, end: pd.Timestamp) -> float:
        rate = float(self.states["rate_pct_day"].loc[cid])
        waste = str(self.states.at[cid, "tipo"])
        return rate * weekday_days(self.weekday_factors[waste], start, end)


def weekday_days(factors: np.ndarray, start: pd.Timestamp, end: pd.Timestamp) -> float:
    """Días de depósito equivalentes entre dos instantes; cada fracción pesa por su día de la semana."""
    total, cursor = 0.0, start
    while cursor < end:
        next_midnight = cursor.normalize() + DAY
        stop = min(next_midnight, end)
        total += (stop - cursor) / DAY * float(factors[cursor.day_of_week])
        cursor = stop
    return total


def daily_grid(readings: pd.DataFrame, at: pd.Timestamp) -> pd.DataFrame:
    """Nivel (%) por contenedor (columnas) y día (filas); las lecturas que no llegaron quedan como NaN."""
    upto = readings_until(readings, at)
    grid = upto.assign(fecha=upto["fecha_hora"].dt.normalize()).pivot_table(
        index="fecha", columns="id", values="nivel_pct", aggfunc="last", dropna=False
    )
    days = pd.date_range(grid.index.min(), at.normalize(), freq="D", name="fecha")
    return grid.reindex(days)


def emptying_starts(levels: np.ndarray, threshold: float) -> np.ndarray:
    """True en el día que abre un tramo: caída mayor que `threshold` frente a la última lectura válida."""
    starts = np.zeros(len(levels), dtype=bool)
    last = np.nan
    for k, value in enumerate(levels):
        if np.isnan(value):
            continue
        if not np.isnan(last) and value < last - threshold:
            starts[k] = True
        last = value
    return starts


@dataclass(frozen=True)
class _Fit:
    rate: float
    rate_se: float
    n_points: int
    n_segments: int
    residual_sd: float


def segment_rate(levels: np.ndarray, starts: np.ndarray, half_life: float) -> _Fit:
    """Pendiente común de los tramos entre vaciados (un intercepto por tramo), con pesos que decaen."""
    t = np.arange(len(levels), dtype=float)
    segment = np.cumsum(starts)
    usable = ~np.isnan(levels) & (levels < SATURATED_PCT)
    weights = 0.5 ** ((t[-1] - t) / half_life)
    t_c, y_c, w_c, kept = [], [], [], 0
    for seg in np.unique(segment[usable]):
        mask = usable & (segment == seg)
        if mask.sum() < 2:  # noqa: PLR2004 — un tramo de un punto no da pendiente
            continue
        w = weights[mask]
        t_c.append(t[mask] - np.average(t[mask], weights=w))
        y_c.append(levels[mask] - np.average(levels[mask], weights=w))
        w_c.append(w)
        kept += 1
    if not kept:
        return _Fit(np.nan, np.nan, 0, 0, np.nan)
    tc, yc, wc = np.concatenate(t_c), np.concatenate(y_c), np.concatenate(w_c)
    den = float(np.sum(wc * tc**2))
    rate = float(np.sum(wc * tc * yc) / den)
    resid = yc - rate * tc
    dof = max(len(tc) - kept - 1, 1)
    residual_sd = float(np.sqrt(np.sum(resid**2) / dof))
    rate_se = float(residual_sd * np.sqrt(np.sum(wc**2 * tc**2)) / den)
    return _Fit(rate, rate_se, len(tc), kept, residual_sd)


def _increments(grid: pd.DataFrame, starts: pd.DataFrame) -> pd.DataFrame:
    """Incremento diario entre dos lecturas válidas consecutivas del mismo tramo, por día de depósito."""
    prev = grid.shift(1)
    ok = grid.notna() & prev.notna() & (grid < SATURATED_PCT) & (prev < SATURATED_PCT) & ~starts
    delta = (grid - prev).where(ok)
    long = delta.reset_index().melt(id_vars="fecha", var_name="id", value_name="delta").dropna()
    # la lectura de las 06:00 del día d recoge sobre todo lo depositado el día d-1
    long["weekday"] = (long["fecha"] - DAY).dt.day_of_week
    return long


def fit_sensor_model(
    readings: pd.DataFrame, containers: pd.DataFrame, at: pd.Timestamp, params: Params
) -> SensorFillModel:
    sm, accuracy = params.sensor_model, params.sensors.accuracy_pct_points
    sigma = accuracy / sm.noise_coverage_sigmas
    threshold = sm.drop_threshold_sigmas * np.sqrt(2) * sigma
    grid = daily_grid(readings, at)
    starts = grid.apply(lambda col: pd.Series(emptying_starts(col.to_numpy(), threshold), index=col.index))
    info = containers.set_index("id")

    rows = []
    for cid in grid.columns:
        levels = grid[cid].to_numpy(dtype=float)
        fit = segment_rate(levels, starts[cid].to_numpy(), sm.rate_half_life_days)
        valid = np.flatnonzero(~np.isnan(levels))
        last_valid = int(valid[-1]) if len(valid) else -1
        start_days = np.flatnonzero(starts[cid].to_numpy())
        rows.append(
            {
                "id": cid,
                "tipo": info.at[cid, "tipo"],
                "capacity_kg": float(info["capacidad_kg"].loc[cid]),
                "rate_pct_day": fit.rate,
                "rate_se_pct_day": fit.rate_se,
                "n_points": fit.n_points,
                "n_segments": fit.n_segments,
                "residual_sd_pct": fit.residual_sd,
                "last_reading_pct": levels[last_valid] if last_valid >= 0 else np.nan,
                "last_reading_day": grid.index[last_valid] if last_valid >= 0 else pd.NaT,
                "last_emptying_day": grid.index[start_days[-1]] if len(start_days) else pd.NaT,
            }
        )
    states = pd.DataFrame(rows).set_index("id")

    increments = _increments(grid, starts).merge(
        states[["tipo", "rate_pct_day"]], left_on="id", right_index=True
    )
    factors: dict[str, np.ndarray] = {}
    process_sd: dict[str, float] = {}
    for waste, inc in increments.groupby("tipo"):
        by_day = inc.groupby("weekday")["delta"].mean().reindex(range(7))
        factors[str(waste)] = (by_day / by_day.mean()).to_numpy()
        expected = inc["rate_pct_day"] * inc["weekday"].map(dict(enumerate(factors[str(waste)])))
        residual_var = float(np.var(inc["delta"] - expected))
        process_sd[str(waste)] = float(np.sqrt(max(residual_var - 2 * sigma**2, 0.0)))

    model = SensorFillModel(at, states, factors, process_sd, sigma)
    return _with_current_level(model)


def _with_current_level(model: SensorFillModel) -> SensorFillModel:
    states = model.states.copy()
    reading_time = model.at
    level, level_sd, source, stale = [], [], [], []
    for cid, row in states.iterrows():
        days_old = int((reading_time.normalize() - row["last_reading_day"]) / DAY)
        if days_old == 0:
            level.append(min(float(row["last_reading_pct"]), 100.0))
            level_sd.append(model.measurement_sd_pct)
            source.append("reading")
        else:
            # lectura ausente: no es un contenedor vacío; se proyecta desde la última válida (S-10)
            since = row["last_reading_day"] + (reading_time - reading_time.normalize())
            grown = model.accumulation_pct(str(cid), since, reading_time)
            sd = np.sqrt(
                model.measurement_sd_pct**2
                + (days_old * row["rate_se_pct_day"]) ** 2
                + days_old * model.process_sd_pct[str(row["tipo"])] ** 2
            )
            level.append(min(float(row["last_reading_pct"]) + grown, 100.0))
            level_sd.append(float(sd))
            source.append("imputed")
        stale.append(days_old)
    states["level_pct"] = level
    states["level_sd_pct"] = level_sd
    states["level_source"] = source
    states["stale_days"] = stale
    states["saturated"] = states["level_pct"] >= SATURATED_PCT
    states["rate_kg_day"] = states["rate_pct_day"] / 100 * states["capacity_kg"]
    return SensorFillModel(
        model.at, states, model.weekday_factors, model.process_sd_pct, model.measurement_sd_pct
    )
