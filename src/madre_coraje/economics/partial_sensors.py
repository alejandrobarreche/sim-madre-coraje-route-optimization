"""Sensorización parcial (#19): qué contenedores sensorizar si solo se hace una parte (S-26, ADR-0005)."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import numpy as np
import pandas as pd
from scipy import stats

from madre_coraje.contracts import Waste
from madre_coraje.economics.comparison import MONTHS_PER_YEAR, sensor_annual_cost
from madre_coraje.economics.risk_threshold import visit_cost
from madre_coraje.estimation.fill_model import FillModel
from madre_coraje.params import WASTES, Params

DAYS_PER_WEEK = 7


def fill_at_collection(
    cap: np.ndarray, kg_per_day: np.ndarray, period_days: float, margin: np.ndarray
) -> np.ndarray:
    """kg medios que hay en el contenedor cuando se vacía con una regla de riesgo (S-26).

    La regla vacía en la última oportunidad antes de que el nivel previsto alcance `margin` (la fracción de
    la capacidad que deja cubierta la incertidumbre); como el nivel avanza a saltos de un periodo, al vaciar
    está de media medio periodo por debajo. Nunca menos de lo que entra en un periodo."""
    out: np.ndarray = np.maximum(cap * margin - kg_per_day * period_days / 2, kg_per_day * period_days)
    return out


def sd_calibration(level: float, coverage: float) -> float:
    """Factor que lleva la desviación del modelo a la que da la cobertura medida en la validación (S-26)."""
    return float(stats.norm.ppf(0.5 + level / 2) / stats.norm.ppf(0.5 + coverage / 2))


def sensor_values(
    model: FillModel,
    containers: pd.DataFrame,
    distances: pd.DataFrame,
    params: Params,
    *,
    at: pd.Timestamp,
    coverage: Mapping[Waste, float],
) -> pd.DataFrame:
    """Ahorro anual de poner un sensor en cada contenedor: visitas que se evitan por saber el nivel (S-26).

    Sin sensor, la regla del escenario 2 vacía cuando P(lleno antes de la siguiente ruta) ≥ τ₂, es decir,
    cuando la mediana prevista llega a capacidad · exp(−z₂ · s): cuanto más incierto el contenedor (s), antes
    se vacía y más visitas hacen falta para el mismo volumen. Con sensor solo queda el error de la lectura."""
    days = params.economics.weeks_per_year * DAYS_PER_WEEK
    sensor_sd = params.sensors.accuracy_pct_points / params.sensor_model.noise_coverage_sigmas / 100
    z1 = stats.norm.ppf(1 - params.policy.max_overflow_risk_s1)
    fee = MONTHS_PER_YEAR * params.sensors.monthly_cost_eur
    cost = sensor_annual_cost(params, 1)
    frames = []
    waste: Waste
    for waste in WASTES:
        ids = containers.loc[containers["tipo"] == waste, "id"].tolist()
        start = pd.DatetimeIndex([at] * len(ids))
        log_kg, sd = model.log_accumulation(ids, start, start + pd.Timedelta(days=days))
        sd = sd * sd_calibration(params.estimation.interval_level, coverage[waste])
        kg_year = np.exp(log_kg)
        kg_day = kg_year / days
        cap = containers.set_index("id").loc[ids, "capacidad_kg"].to_numpy(dtype=float)
        period = DAYS_PER_WEEK / len(params.planning.dynamic_weekdays[waste])
        z2 = stats.norm.ppf(1 - params.policy.max_overflow_risk_s2[waste])
        without = kg_year / fill_at_collection(cap, kg_day, period, np.exp(-z2 * sd))
        with_sensor = kg_year / fill_at_collection(cap, kg_day, period, np.full(len(ids), 1 - z1 * sensor_sd))
        unit = visit_cost(containers, distances, params, waste).reindex(ids).to_numpy()
        value = unit * (without - with_sensor)
        info = containers.set_index("id").loc[ids]
        frames.append(
            pd.DataFrame(
                {
                    "id": ids,
                    "tipo": waste,
                    "barrio": info["barrio"].to_numpy(),
                    "ubicacion": info["ubicacion"].to_numpy(),
                    "kg_year": kg_year,
                    "sd_log": sd,
                    "visits_without": without,
                    "visits_with": with_sensor,
                    "visit_cost_eur": unit,
                    "value_eur": value,
                    "net_eur": value - cost,
                    # precio de instalación con el que este sensor se pagaría solo (S-24)
                    "break_even_install_eur": (value - fee) * params.sensors.lifetime_years,
                }
            )
        )
    out = pd.concat(frames, ignore_index=True)
    out = out.sort_values(["value_eur", "id"], ascending=[False, True], kind="stable").reset_index(drop=True)
    return out.assign(rank=np.arange(1, len(out) + 1))


def coverage_curve(values: pd.DataFrame, sensor_cost_eur: float) -> pd.DataFrame:
    """Saldo anual de sensorizar los k primeros del ranking, de k = 0 a todos."""
    net = np.concatenate([[0.0], np.cumsum(values["value_eur"].to_numpy() - sensor_cost_eur)])
    return pd.DataFrame({"k": np.arange(len(net)), "net_eur": net})


def partial_summary(
    values: pd.DataFrame, params: Params, coverage: Mapping[Waste, float], top: int
) -> dict[str, Any]:
    cost = sensor_annual_cost(params, 1)
    fee = MONTHS_PER_YEAR * params.sensors.monthly_cost_eur
    curve = coverage_curve(values, cost)
    best = int(np.argmax(curve["net_eur"].to_numpy()))
    chosen = values.head(best)
    cols = ["rank", "id", "tipo", "barrio", "ubicacion", "kg_year", "sd_log", "visits_without", "visits_with",
            "visit_cost_eur", "value_eur", "net_eur", "break_even_install_eur"]  # fmt: skip
    return {
        "sensor_annual_cost_eur": round(cost, 2),
        "sensor_fee_annual_eur": round(fee, 2),
        "sd_factor": {
            w: round(sd_calibration(params.estimation.interval_level, coverage[w]), 4) for w in WASTES
        },
        "optimal": {
            "n_sensors": best,
            "ids": chosen["id"].tolist(),
            "value_eur": round(float(chosen["value_eur"].sum()), 2),
            "net_saving_eur": round(float(curve["net_eur"].max()), 2),
        },
        "worth_if_install_free": int((values["value_eur"] > fee).sum()),
        "all_sensors": {
            "value_eur": round(float(values["value_eur"].sum()), 2),
            "net_eur": round(float(curve["net_eur"].iloc[-1]), 2),
        },
        "by_waste": {
            w: {
                "value_eur": round(float(values.loc[values["tipo"] == w, "value_eur"].sum()), 2),
                "visits_without": round(float(values.loc[values["tipo"] == w, "visits_without"].sum()), 1),
                "visits_with": round(float(values.loc[values["tipo"] == w, "visits_with"].sum()), 1),
                "n_worth": int(((values["tipo"] == w) & (values["value_eur"] > cost)).sum()),
            }
            for w in WASTES
        },
        "top": values.head(top)[cols].round(4).to_dict(orient="records"),
    }
