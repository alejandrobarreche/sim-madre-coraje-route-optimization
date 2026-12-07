from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from madre_coraje.io.sensors import load_sensor_readings
from madre_coraje.params import Params
from madre_coraje.selection.sensors import emptying_starts, fit_sensor_model, weekday_days

START = pd.Timestamp("2026-09-28 06:00")
AT = pd.Timestamp("2026-11-23 06:00")
DAYS = (AT - START).days + 1


def _synthetic(
    rates: dict[str, float],
    empties: tuple[int, ...] = (20, 40),
    weekday_factor: dict[int, float] | None = None,
    nan_rate: float = 0.03,
    seed: int = 0,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    rng = np.random.default_rng(seed)
    factor = (
        np.ones(7) if weekday_factor is None else np.array([weekday_factor.get(d, 1.0) for d in range(7)])
    )
    factor = factor / factor.mean()
    rows = []
    for cid, rate in rates.items():
        level = 5.0
        for k in range(DAYS):
            ts = START + pd.Timedelta(days=k)
            if k in empties:
                level = 1.0
            elif k > 0:
                deposit_day = (ts - pd.Timedelta(days=1)).day_of_week
                level += rate * factor[deposit_day]
            reading = min(level + rng.normal(0, 2), 100.0)
            if rng.random() < nan_rate and k != DAYS - 1:
                reading = np.nan
            rows.append({"fecha_hora": ts, "id": cid, "tipo": "TEX", "nivel_pct": max(reading, 0.0)})
    containers = pd.DataFrame({"id": list(rates), "tipo": "TEX", "capacidad_kg": 220.0})
    return pd.DataFrame(rows), containers


def test_emptying_detection_skips_missing_readings() -> None:
    levels = np.array([10, 20, np.nan, 40, 3, 9, np.nan, 2, 15])
    assert emptying_starts(levels, threshold=14).tolist() == [
        False, False, False, False, True, False, False, False, False,
    ]  # fmt: skip


def test_recovers_rates_between_emptyings(params: Params) -> None:
    rates = {f"TEX-{k:03d}": 2.0 + 0.2 * k for k in range(1, 31)}
    readings, containers = _synthetic(rates)
    states = fit_sensor_model(readings, containers, AT, params).states
    errors = states["rate_pct_day"] - pd.Series(rates)
    assert errors.abs().mean() < 0.3
    assert errors.abs().max() < 1.0
    assert (states["n_segments"] == 3).all()


def test_saturated_readings_do_not_bias_the_rate(params: Params) -> None:
    readings, containers = _synthetic({"TEX-001": 9.0}, empties=(25, 50), nan_rate=0)
    assert (readings["nivel_pct"] == 100).sum() > 5
    states = fit_sensor_model(readings, containers, AT, params).states
    assert states.at["TEX-001", "rate_pct_day"] == pytest.approx(9.0, abs=1.0)


def test_missing_reading_is_projected_not_empty(params: Params) -> None:
    readings, containers = _synthetic({"TEX-001": 4.0, "TEX-002": 4.0}, nan_rate=0)
    last = readings["fecha_hora"] == AT
    previous = readings[(readings["id"] == "TEX-001") & (readings["fecha_hora"] == AT - pd.Timedelta(days=1))]
    readings.loc[last & (readings["id"] == "TEX-001"), "nivel_pct"] = np.nan
    state = fit_sensor_model(readings, containers, AT, params).states.loc["TEX-001"]
    assert state["level_source"] == "imputed"
    assert state["stale_days"] == 1
    assert state["level_pct"] == pytest.approx(float(previous["nivel_pct"].iloc[0]) + 4.0, abs=2.5)
    assert state["level_sd_pct"] > params.sensors.accuracy_pct_points / 2


def test_recovers_weekend_effect(params: Params) -> None:
    rates = {f"TEX-{k:03d}": 6.0 for k in range(1, 41)}
    readings, containers = _synthetic(rates, weekday_factor={5: 1.6, 6: 1.6}, seed=3)
    factors = fit_sensor_model(readings, containers, AT, params).weekday_factors["TEX"]
    truth = np.array([1, 1, 1, 1, 1, 1.6, 1.6]) / np.mean([1, 1, 1, 1, 1, 1.6, 1.6])
    assert factors == pytest.approx(truth, abs=0.12)


def test_weekday_days_integrates_partial_days() -> None:
    factors = np.array([1.0, 1, 1, 1, 1, 2, 2])
    friday_noon = pd.Timestamp("2026-11-27 12:00")
    assert weekday_days(factors, friday_noon, friday_noon + pd.Timedelta(days=1)) == pytest.approx(1.5)
    monday = pd.Timestamp("2026-11-23 06:00")
    assert weekday_days(factors, monday, monday + pd.Timedelta(days=7)) == pytest.approx(9.0)


def test_real_sensors_on_planning_day(containers: pd.DataFrame, params: Params) -> None:
    states = fit_sensor_model(load_sensor_readings(), containers, AT, params).states
    assert len(states) == 90
    assert (states["rate_pct_day"] > 0).all()
    assert set(states.index[states["level_source"] == "imputed"]) == {"ACE-012", "ACE-013", "TEX-022"}
    assert states.loc[states["tipo"] == "TEX", "saturated"].sum() == 5
    assert states["level_pct"].between(0, 100).all()
