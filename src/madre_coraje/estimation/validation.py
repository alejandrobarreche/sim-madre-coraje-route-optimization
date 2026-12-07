"""Validación temporal del modelo de llenado (#15): entrena hasta el corte y predice lo posterior (S-19)."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import numpy as np
import pandas as pd

from madre_coraje.contracts import Waste
from madre_coraje.estimation.fill_model import OVERFLOW, FillModel

CURVE_THRESHOLDS = (0.01, 0.02, 0.05, 0.10, 0.15, 0.20, 0.30, 0.40, 0.50, 0.70, 0.90)
NEW_CONTAINERS_FROM = pd.Timestamp(
    "2026-01-01"
)  # ENUNCIADO: «tres contenedores de textil se instalaron en 2026»


def naive_rates(train: pd.DataFrame) -> tuple[pd.Series, pd.Series]:
    """Referencia ingenua: kg/día medio de cada contenedor en sus visitas pesadas y sin desborde."""
    usable = train[train["kg_recogidos"].notna() & train["estado_observado"].ne(OVERFLOW)]
    totals = usable.groupby(["tipo", "id"])[["kg_recogidos", "dias_desde_ultima"]].sum()
    per_container = (totals["kg_recogidos"] / totals["dias_desde_ultima"]).droplevel("tipo")
    by_waste = totals.groupby("tipo").sum()
    return per_container, by_waste["kg_recogidos"] / by_waste["dias_desde_ultima"]


def predict_visits(
    model: FillModel, history: pd.DataFrame, containers: pd.DataFrame, level: float
) -> pd.DataFrame:
    """Una fila por visita posterior al corte con lo que el modelo esperaba encontrar en ella."""
    test = history[history["fecha"] > model.until].reset_index(drop=True)
    end = pd.DatetimeIndex(test["fecha"]) + pd.Timedelta(days=model.anchor_day_fraction)
    start = end - pd.to_timedelta(test["dias_desde_ultima"].to_numpy(), unit="D")
    pred = model.accumulation(test["id"].tolist(), start, end, level)

    train = history[history["fecha"] <= model.until]
    per_container, by_waste = naive_rates(train)
    rate = test["id"].map(per_container).fillna(test["tipo"].map(by_waste))
    capacity = test["id"].map(containers.set_index("id")["capacidad_kg"])
    installed = test["id"].map(containers.set_index("id")["fecha_alta"])

    weighted = test["kg_recogidos"].notna()
    overflow = test["estado_observado"].eq(OVERFLOW)
    return test.assign(
        capacity_kg=capacity,
        kg_pred=pred["kg_mean"].to_numpy(),
        kg_low=pred["kg_low"].to_numpy(),
        kg_high=pred["kg_high"].to_numpy(),
        p_overflow=pred["p_full"].to_numpy(),
        kg_naive=np.minimum(rate * test["dias_desde_ultima"], capacity),
        overflow=overflow,
        weighted=weighted,
        in_mae=weighted & ~overflow,
        new_container=installed >= NEW_CONTAINERS_FROM,
    )


def confusion(visits: pd.DataFrame, threshold: float) -> dict[str, int]:
    alarm = visits["p_overflow"] >= threshold
    actual = visits["overflow"]
    return {
        "anticipated": int((alarm & actual).sum()),
        "missed": int((~alarm & actual).sum()),
        "false_alarms": int((alarm & ~actual).sum()),
        "quiet_ok": int((~alarm & ~actual).sum()),
    }


def _errors(rows: pd.DataFrame) -> dict[str, Any]:
    error = rows["kg_pred"] - rows["kg_recogidos"]
    inside = rows["kg_recogidos"].between(rows["kg_low"], rows["kg_high"])
    return {
        "visits": len(rows),
        "mae_kg": round(float(error.abs().mean()), 2),
        "bias_kg": round(float(error.mean()), 2),
        "mae_naive_kg": round(float((rows["kg_naive"] - rows["kg_recogidos"]).abs().mean()), 2),
        "coverage": round(float(inside.mean()), 4),
    }


def validation_summary(
    visits: pd.DataFrame, thresholds: Mapping[Waste, float], level: float
) -> dict[str, Any]:
    by_waste: dict[str, Any] = {}
    for waste, group in visits.groupby("tipo"):
        mae_rows = group[group["in_mae"]]
        weighted = group[group["weighted"]]
        cm = confusion(group, thresholds[waste])  # type: ignore[index]
        overflows = cm["anticipated"] + cm["missed"]
        alarms = cm["anticipated"] + cm["false_alarms"]
        by_waste[str(waste)] = {
            "test_visits": len(group),
            "missing_weight_visits": int((~group["weighted"]).sum()),
            "overflows": overflows,
            **_errors(mae_rows),
            "mae_all_weighted_kg": round(
                float((weighted["kg_pred"] - weighted["kg_recogidos"]).abs().mean()), 2
            ),
            "new_containers": _errors(mae_rows[mae_rows["new_container"]])
            if mae_rows["new_container"].any()
            else None,
            "confusion": cm,
            "recall": round(cm["anticipated"] / overflows, 4) if overflows else None,
            "precision": round(cm["anticipated"] / alarms, 4) if alarms else None,
            "curve": [{"threshold": t, **confusion(group, t)} for t in CURVE_THRESHOLDS],
        }
    return {
        "test_from": str((visits["fecha"].min()).date()),
        "test_to": str((visits["fecha"].max()).date()),
        "alarm_threshold": dict(thresholds),
        "interval_level": level,
        "by_waste": by_waste,
    }
