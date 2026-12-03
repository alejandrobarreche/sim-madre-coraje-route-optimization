from __future__ import annotations

import pandas as pd

from madre_coraje.io.sensors import load_sensor_readings
from madre_coraje.selection.sensors import latest_fill

PLANNING = pd.Timestamp("2026-11-23 06:00")


def test_latest_fill_covers_all_containers_without_future_data() -> None:
    latest = latest_fill(load_sensor_readings(), PLANNING)
    assert len(latest) == 90
    assert (latest["fecha_hora"] <= PLANNING).all()
    assert (latest["stale_days"] >= 0).all()


def test_missing_reading_falls_back_to_previous_day() -> None:
    readings = load_sensor_readings()
    cid = readings["id"].iloc[0]
    mask = (readings["id"] == cid) & (readings["fecha_hora"] == PLANNING)
    readings.loc[mask, "nivel_pct"] = float("nan")
    assert latest_fill(readings, PLANNING).loc[cid, "stale_days"] >= 1
