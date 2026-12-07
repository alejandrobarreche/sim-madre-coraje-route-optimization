"""Regla de selección: riesgo de desborde antes de la siguiente oportunidad y premio por recoger (S-12)."""

from __future__ import annotations

import datetime as dt

import numpy as np
import pandas as pd
from scipy import stats

from madre_coraje.contracts import Waste
from madre_coraje.params import Params, hhmm_to_min
from madre_coraje.selection.sensors import SensorFillModel

FULL_PCT = 100.0
Z90 = 1.645


def at_minute(day: dt.date | pd.Timestamp, minute: float) -> pd.Timestamp:
    return pd.Timestamp(day).normalize() + pd.Timedelta(minutes=minute)


def risk_horizon(params: Params, waste: Waste) -> pd.Timestamp:
    # S-12: si no se recoge hoy, puede tocarle el último en la siguiente ruta → fin de esa jornada
    return at_minute(params.planning.next_opportunity[waste], params.operations.shift_end_min)


def overflow_probability(mean_pct: np.ndarray, sd_pct: np.ndarray) -> np.ndarray:
    """P(nivel ≥ 100 %) con nivel ~ N(media, sd²) (ec. @eq-risk)."""
    return np.asarray(stats.norm.sf((FULL_PCT - mean_pct) / np.maximum(sd_pct, 1e-6)), dtype=float)


def sensor_selection(model: SensorFillModel, params: Params, waste: Waste) -> pd.DataFrame:
    """Riesgo, carga prevista y clase (obligatorio, opcional o fuera) de cada contenedor de `waste`."""
    states = model.states[model.states["tipo"] == waste].copy()
    at, horizon = model.at, risk_horizon(params, waste)
    shift_end = at_minute(at, params.operations.shift_end_min)
    days = (horizon - at) / pd.Timedelta(days=1)

    grown_horizon = np.array([model.accumulation_pct(str(cid), at, horizon) for cid in states.index])
    grown_today = np.array([model.accumulation_pct(str(cid), at, shift_end) for cid in states.index])
    mean = states["level_pct"].to_numpy() + grown_horizon
    sd = np.sqrt(
        states["level_sd_pct"].to_numpy() ** 2
        + (days * states["rate_se_pct_day"].to_numpy()) ** 2
        + days * model.process_sd_pct[waste] ** 2
    )  # ec. @eq-risk-sd
    risk = overflow_probability(mean, sd)
    risk[states["saturated"].to_numpy()] = 1.0

    capacity = states["capacity_kg"].to_numpy()
    level_kg = states["level_pct"].to_numpy() / 100 * capacity
    today_kg = grown_today / 100 * capacity
    minutes_today = params.operations.shift_end_min - hhmm_to_min(params.planning.sensor_reading_time)
    policy, overflow_cost = params.policy, params.waste[waste].overflow_cost_eur

    out = pd.DataFrame(
        {
            "level_pct": states["level_pct"],
            "level_sd_pct": states["level_sd_pct"],
            "level_low_pct": np.clip(states["level_pct"] - Z90 * states["level_sd_pct"], 0.0, FULL_PCT),
            "level_high_pct": np.clip(states["level_pct"] + Z90 * states["level_sd_pct"], 0.0, FULL_PCT),
            "level_source": states["level_source"],
            "saturated": states["saturated"],
            "forecast_pct": mean,
            "forecast_sd_pct": sd,
            "overflow_prob": risk,
            "level_kg": level_kg,
            "rate_kg_per_min": today_kg / minutes_today,
            "load_kg": np.minimum(level_kg + today_kg, capacity),  # S-12: kg a las 15:00, cota de la carga
            "capacity_kg": capacity,
            "mandatory": risk >= policy.max_overflow_risk_s1,
            "penalty_eur": risk * overflow_cost,  # ec. @eq-prize
        },
        index=states.index,
    )
    out["candidate"] = out["mandatory"] | (out["overflow_prob"] >= policy.min_candidate_risk)
    # orden estable (empates en p = 1 por id) para que el JSON sea igual en cualquier máquina
    return out.sort_index().sort_values("overflow_prob", ascending=False, kind="stable")
