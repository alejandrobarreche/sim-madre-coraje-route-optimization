"""Riesgo máximo aceptado en el escenario 2 a partir de los costes (S-03, S-22)."""

from __future__ import annotations

from collections.abc import Callable, Sequence
from typing import Any

import numpy as np
import pandas as pd

from madre_coraje.contracts import Waste
from madre_coraje.estimation.validation import confusion
from madre_coraje.params import Params
from madre_coraje.planning import DayResult


def visit_cost(containers: pd.DataFrame, distances: pd.DataFrame, params: Params, waste: Waste) -> pd.Series:
    """Coste marginal (€) de añadir cada contenedor a una ruta que ya pasa por sus dos vecinos más cercanos.

    Desvío = d(a, i) + d(i, b) − d(a, b), con a y b los dos puntos más cercanos de su residuo o la base;
    se paga en km y en tiempo de conductor, más el vaciado (S-22)."""
    w, ops = params.waste[waste], params.operations
    eur_per_min = ops.driver_cost_eur_per_hour / 60
    ids = containers.loc[containers["tipo"] == waste, "id"].tolist()
    points = [ops.depot_id, *ids]
    d = distances.loc[points, points].to_numpy(dtype=float)
    out = {}
    for i, cid in enumerate(ids, start=1):
        others = np.delete(np.arange(len(points)), i)
        a, b = others[np.argsort(d[i, others], kind="stable")[:2]]
        detour_km = max(d[a, i] + d[i, b] - d[a, b], 0.0)
        minutes = detour_km / ops.speed_kmh * 60 + w.service_time_min
        out[cid] = detour_km * w.cost_per_km_eur + minutes * eur_per_min
    return pd.Series(out, name="visit_cost_eur")


def break_even_risk(visit_cost_eur: float, overflow_cost_eur: float) -> float:
    """p* tal que p* × coste del desborde = coste marginal de la visita (S-03)."""
    return min(visit_cost_eur / overflow_cost_eur, 1.0)


def validation_grid(step: float) -> list[float]:
    return [round(float(t), 4) for t in np.arange(step, 1.0, step)]


def validation_cost_curve(
    visits: pd.DataFrame, thresholds: Sequence[float], visit_cost_eur: float, overflow_cost_eur: float
) -> pd.DataFrame:
    """Coste de las visitas de validación de un residuo si se hubiera alarmado con cada umbral.

    Falsa alarma = una visita adelantada (coste marginal); desborde no anticipado = coste del desborde."""
    rows = []
    for tau in thresholds:
        cm = confusion(visits, tau)
        rows.append(
            {
                "threshold": tau,
                **cm,
                "false_alarm_cost_eur": cm["false_alarms"] * visit_cost_eur,
                "missed_cost_eur": cm["missed"] * overflow_cost_eur,
            }
        )
    out = pd.DataFrame(rows)
    out["cost_eur"] = out["false_alarm_cost_eur"] + out["missed_cost_eur"]
    return out


def choose_threshold(curve: pd.DataFrame) -> float:
    """Umbral de coste mínimo; ante empate, el menor (más servicio por el mismo coste)."""
    best = curve["cost_eur"].min()
    return float(curve.loc[np.isclose(curve["cost_eur"], best), "threshold"].min())


def day_curve(
    plan_for: Callable[[float], DayResult],
    thresholds: Sequence[float],
    overflow_cost_eur: float,
    sensor_risk: pd.Series | None = None,
) -> pd.DataFrame:
    """Selección y ruta del día para cada umbral: coste de ruta, desbordes esperados y coste total.

    `sensor_risk` (id → P de los sensores) solo mide después lo que deja cada plan; no decide (S-21)."""
    rows: list[dict[str, Any]] = []
    for tau in thresholds:
        day = plan_for(tau)
        sel, kpis = day.selection, day.plan.kpis
        visited = {s.container_id for t in day.plan.trips for s in t.stops}
        left = sel.index.difference(pd.Index(sorted(visited)))
        row: dict[str, Any] = {
            "threshold": tau,
            "mandatory": int(sel["mandatory"].sum()),
            "visited": len(visited),
            "postponed": len(day.plan.postponed),
            "trips": len(day.plan.trips),
            "km": kpis.km,
            "end_min": kpis.end_min,
            "operating_cost_eur": kpis.cost_eur,
            "expected_overflows": float(sel.loc[left, "overflow_prob"].sum()),
        }
        row["total_cost_eur"] = row["operating_cost_eur"] + row["expected_overflows"] * overflow_cost_eur
        if sensor_risk is not None:
            row["expected_overflows_sensors"] = float(sensor_risk.reindex(left).fillna(0.0).sum())
            row["total_cost_sensors_eur"] = (
                row["operating_cost_eur"] + row["expected_overflows_sensors"] * overflow_cost_eur
            )
        rows.append(row)
    return pd.DataFrame(rows)
