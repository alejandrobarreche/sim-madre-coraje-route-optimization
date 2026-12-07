"""Regla de selección del escenario 2: la de S-12 con el riesgo del modelo de llenado (S-20)."""

from __future__ import annotations

import numpy as np
import pandas as pd

from madre_coraje.contracts import Waste
from madre_coraje.estimation.fill_model import FillModel
from madre_coraje.params import Params

MEDIAN = 0.5


def model_selection(
    model: FillModel,
    params: Params,
    waste: Waste,
    *,
    at: pd.Timestamp,
    horizon: pd.Timestamp,
    shift_end: pd.Timestamp,
    threshold: float | None = None,
) -> pd.DataFrame:
    """Riesgo, carga prevista y clase de cada contenedor de `waste` con el mismo esquema que S1.

    `threshold` sustituye al riesgo máximo de params.yaml (barrido de S-22)."""
    tau = params.policy.max_overflow_risk_s2[waste] if threshold is None else threshold
    level = params.estimation.interval_level
    states = model.state(at, horizon, level)
    states = states[states["tipo"] == waste]
    ids = states.index.tolist()
    start = pd.DatetimeIndex(states["last_emptied"])
    today = model.accumulation(ids, start, pd.DatetimeIndex([shift_end] * len(ids)), level).set_index("id")

    capacity = states["capacity_kg"].to_numpy(dtype=float)
    level_kg = states["kg_mean"].to_numpy()
    load_kg = today.loc[ids, "kg_mean"].to_numpy()  # S-20: E[min(acumulado, capacidad)] a las 15:00
    minutes_today = (shift_end - at) / pd.Timedelta(minutes=1)
    risk = states["p_overflow"].to_numpy()
    policy, overflow_cost = params.policy, params.waste[waste].overflow_cost_eur

    out = pd.DataFrame(
        {
            "level_pct": level_kg / capacity * 100,
            # E[min(A, c)] < c aunque el cuantil inferior ya toque la capacidad: la banda no queda por encima
            "level_low_pct": np.minimum(states["kg_low"].to_numpy(), level_kg) / capacity * 100,
            "level_high_pct": states["kg_high"].to_numpy() / capacity * 100,
            "level_source": "model",
            # la mediana ya supera la capacidad: el contenedor se da por lleno al planificar
            "saturated": states["p_full_now"].to_numpy() >= MEDIAN,
            "overflow_prob": risk,
            "level_kg": level_kg,
            "rate_kg_per_min": np.maximum(load_kg - level_kg, 0.0) / minutes_today,
            "load_kg": load_kg,
            "capacity_kg": capacity,
            "mandatory": risk >= tau,
            "penalty_eur": risk * overflow_cost,  # ec. @eq-prize
            "fill_q50": states["fill_q50"],
        },
        index=states.index,
    )
    out["candidate"] = out["mandatory"] | (out["overflow_prob"] >= policy.min_candidate_risk)
    return out.sort_index().sort_values("overflow_prob", ascending=False, kind="stable")
