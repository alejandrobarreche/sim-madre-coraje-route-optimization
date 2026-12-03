from __future__ import annotations

import pandas as pd


def readings_until(readings: pd.DataFrame, at: pd.Timestamp) -> pd.DataFrame:
    return readings[readings["fecha_hora"] <= at]


def latest_fill(readings: pd.DataFrame, at: pd.Timestamp) -> pd.DataFrame:
    """Última lectura válida por contenedor hasta `at`; `stale_days` > 0 si falta la del día."""
    valid = readings_until(readings, at).dropna(subset=["nivel_pct"])
    latest = valid.sort_values("fecha_hora").groupby("id").tail(1).set_index("id")
    latest["stale_days"] = (at.normalize() - latest["fecha_hora"].dt.normalize()).dt.days
    return latest[["tipo", "fecha_hora", "nivel_pct", "stale_days"]]
