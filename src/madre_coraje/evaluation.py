"""Escenario 2 frente a las lecturas reales del día de planificación: solo para evaluar, después (S-21)."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

SATURATED_PCT = 99.95
DECISIONS = {
    (True, True): "ambos",
    (True, False): "solo S2",
    (False, True): "solo S1",
    (False, False): "ninguno",
}


def readings_at(readings: pd.DataFrame, at: pd.Timestamp) -> pd.Series:
    """Nivel (%) leído exactamente en `at`; la lectura que no llegó no se sustituye por otra."""
    return readings.loc[readings["fecha_hora"] == at].set_index("id")["nivel_pct"].dropna()


def sensor_check(estimates: pd.DataFrame, reading_pct: pd.Series, decisions: pd.DataFrame) -> pd.DataFrame:
    """Error por contenedor de los kg estimados a la hora de planificar frente a la lectura del sensor.

    `estimates`: id → tipo, barrio, capacity_kg, kg_mean, kg_low, kg_high.
    `decisions`: id → p_s1, p_s2, s1_collects, s2_collects.
    """
    out = estimates.join(decisions, how="left")
    cap = out["capacity_kg"].to_numpy(dtype=float)
    pct = reading_pct.reindex(out.index)
    out["sensor_pct"] = pct
    out["sensor_kg"] = pct / 100 * cap
    out["sensor_missing"] = pct.isna()
    # S-21: al 100 % el sensor solo dice que el acumulado es ≥ capacidad (dato censurado)
    out["sensor_saturated"] = pct >= SATURATED_PCT
    exact = ~out["sensor_missing"] & ~out["sensor_saturated"]
    out["in_error"] = exact
    out["error_kg"] = (out["kg_mean"] - out["sensor_kg"]).where(exact)
    out["in_interval"] = ((out["sensor_kg"] >= out["kg_low"]) & (out["sensor_kg"] <= out["kg_high"])).where(
        exact
    )
    out["decision"] = [
        DECISIONS[(bool(s2), bool(s1))] for s2, s1 in zip(out["s2_collects"], out["s1_collects"], strict=True)
    ]
    return out


def sensor_check_summary(table: pd.DataFrame) -> dict[str, Any]:
    by_waste: dict[str, Any] = {}
    for waste, rows in table.groupby("tipo"):
        exact = rows[rows["in_error"]]
        err = exact["error_kg"]
        worst = str(err.abs().idxmax()) if len(err) else None
        left_by_s2 = ~rows["s2_collects"].astype(bool)
        by_waste[str(waste)] = {
            "containers": len(rows),
            "readings_used": len(exact),
            "missing_readings": int(rows["sensor_missing"].sum()),
            "saturated_readings": int(rows["sensor_saturated"].sum()),
            "mae_kg": round(float(err.abs().mean()), 2),
            "bias_kg": round(float(err.mean()), 2),
            "rmse_kg": round(float(np.sqrt((err**2).mean())), 2),
            "mae_pct": round(float((err.abs() / exact["capacity_kg"]).mean() * 100), 2),
            "coverage": round(float(exact["in_interval"].astype(float).mean()), 4),
            "worst": {"id": worst, "error_kg": round(float(err.loc[worst]), 1)} if worst else None,
            "kg_estimated": round(float(rows["kg_mean"].sum()), 1),
            "kg_measured": round(
                float(exact["sensor_kg"].sum() + rows.loc[rows["sensor_saturated"], "capacity_kg"].sum()), 1
            ),
            "decisions": {d: int((rows["decision"] == d).sum()) for d in DECISIONS.values()},
            "saturated_left_by_s2": int((rows["sensor_saturated"] & left_by_s2).sum()),
            # desbordes esperados de lo que deja S2 medidos con el riesgo de los sensores (S-12)
            "expected_overflows_by_sensors": round(float(rows.loc[left_by_s2, "p_s1"].sum()), 3),
            "expected_overflows_by_model": round(float(rows.loc[left_by_s2, "p_s2"].sum()), 3),
        }
    return by_waste
