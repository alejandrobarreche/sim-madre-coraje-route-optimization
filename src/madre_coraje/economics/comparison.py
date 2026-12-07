"""Coste anual de cada política y saldo de los sensores a partir de la simulación (S-24, S-25)."""

from __future__ import annotations

import datetime as dt
from collections.abc import Mapping
from typing import Any, cast

import numpy as np
import pandas as pd

from madre_coraje.params import WASTES, Params

MONTHS_PER_YEAR = 12
POLICY_LABELS = {"fixed": "Rutas fijas", "S1": "Escenario 1 (sensores)", "S2": "Escenario 2 (sin sensores)"}


Totals = dict[str, dict[str, dict[str, float]]]


def window_totals(days: pd.DataFrame) -> Totals:
    """Totales del periodo simulado: política → residuo → magnitud."""
    table = (
        days.groupby(["policy", "tipo"])
        .agg(
            route_days=("route_day", "sum"),
            visits=("visits", "sum"),
            km=("km", "sum"),
            route_cost_eur=("route_cost_eur", "sum"),
            driver_cost_eur=("driver_cost_eur", "sum"),
            operating_cost_eur=("operating_cost_eur", "sum"),
            kg=("kg", "sum"),
            overflows=("overflows", "sum"),
            postponed=("postponed", "sum"),
            overloaded_trips=("overloaded_trips", "sum"),
        )
        .astype(float)
    )
    out: Totals = {}
    for key, row in table.iterrows():
        policy, waste = cast(tuple[str, str], key)
        out.setdefault(str(policy), {})[str(waste)] = {str(k): float(v) for k, v in row.items()}
    return out


def seasonal_factor(monthly_factor: dict[str, float], start: dt.date, end: dt.date) -> float:
    """Media anual del factor mensual de llenado frente a su media en el periodo simulado (S-25).

    Multiplica lo del periodo para llevarlo a un año medio: < 1 si el periodo es de los que más llenan."""
    window = pd.date_range(pd.Timestamp(start), pd.Timestamp(end), freq="D")
    year = pd.date_range(pd.Timestamp(start), periods=365, freq="D")
    f = {int(k): float(v) for k, v in monthly_factor.items()}
    return float(np.mean([f[d.month] for d in year]) / np.mean([f[d.month] for d in window]))


def sensor_annual_cost(params: Params, n_sensors: int) -> float:
    """Amortización lineal de la instalación más la cuota, sin descuento financiero (S-24)."""
    s = params.sensors
    return n_sensors * (s.install_cost_eur / s.lifetime_years + MONTHS_PER_YEAR * s.monthly_cost_eur)


def annual_comparison(
    totals: Totals,
    params: Params,
    weeks_simulated: float,
    seasonal: Mapping[str, float],
    n_sensors: int,
) -> dict[str, Any]:
    """Lleva cada política a un año y calcula el saldo de sensorizar los 90 contenedores.

    Misma cuenta que la hoja «Comparativa» de comparativa_sensores.xlsx."""
    scale = params.economics.weeks_per_year / weeks_simulated
    by_policy: dict[str, Any] = {}
    for policy in POLICY_LABELS:
        rows: dict[str, Any] = {}
        for waste in WASTES:
            t = totals[policy][waste]
            factor = scale * seasonal[waste]
            overflow_cost = params.waste[waste].overflow_cost_eur
            operating = float(t["operating_cost_eur"]) * factor
            overflows = float(t["overflows"]) * factor
            rows[waste] = {
                "operating_cost_eur": round(operating, 2),
                "overflows": round(overflows, 2),
                "overflow_cost_eur": round(overflows * overflow_cost, 2),
                "total_cost_eur": round(operating + overflows * overflow_cost, 2),
                "kg": round(float(t["kg"]) * factor, 1),
            }
        rows["total_cost_eur"] = round(sum(rows[w]["total_cost_eur"] for w in WASTES), 2)
        by_policy[policy] = rows
    sensors = sensor_annual_cost(params, n_sensors)
    s = params.sensors
    saving = by_policy["S2"]["total_cost_eur"] - by_policy["S1"]["total_cost_eur"]
    break_even_install = s.lifetime_years * (saving / n_sensors - MONTHS_PER_YEAR * s.monthly_cost_eur)
    return {
        "scale_to_year": round(scale, 4),
        "seasonal_factor": {w: round(v, 4) for w, v in seasonal.items()},
        "by_policy": by_policy,
        "sensor_annual_cost_eur": round(sensors, 2),
        "sensor_fees_annual_eur": round(n_sensors * MONTHS_PER_YEAR * s.monthly_cost_eur, 2),
        "sensor_saving_per_sensor_eur": round(saving / n_sensors, 2),
        "sensor_fee_per_sensor_eur": round(MONTHS_PER_YEAR * s.monthly_cost_eur, 2),
        "sensor_cost_to_saving": round(sensors / saving, 2) if saving > 0 else None,
        "dynamic_saving_vs_fixed_eur": round(
            by_policy["fixed"]["total_cost_eur"] - by_policy["S2"]["total_cost_eur"], 2
        ),
        "sensor_saving_eur": round(saving, 2),
        "sensor_balance_eur": round(saving - sensors, 2),
        "sensors_pay_off": bool(saving > sensors),
        "break_even_install_cost_eur": round(break_even_install, 2),
    }
