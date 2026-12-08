from __future__ import annotations

import json
from typing import Any

import numpy as np
import pandas as pd
import pytest

from madre_coraje.economics.partial_sensors import coverage_curve, fill_at_collection, sd_calibration
from madre_coraje.io.paths import RESULTS


@pytest.fixture(scope="module")
def published() -> dict[str, Any]:
    return json.loads((RESULTS / "partial_sensors.json").read_text())


@pytest.fixture(scope="module")
def ranking() -> pd.DataFrame:
    return pd.DataFrame(json.loads((RESULTS / "partial_sensors" / "ranking.json").read_text())["ranking"])


def test_fill_at_collection_is_half_a_period_below_the_margin() -> None:
    fill = fill_at_collection(np.array([200.0]), np.array([10.0]), 2.0, np.array([0.8]))
    assert fill[0] == pytest.approx(200 * 0.8 - 10)


def test_fill_at_collection_never_below_one_period() -> None:
    # tan incierto que vaciaría antes de que entre un periodo: se vacía en cada ruta
    fill = fill_at_collection(np.array([200.0]), np.array([30.0]), 7.0, np.array([0.5]))
    assert fill[0] == pytest.approx(30 * 7)


def test_more_uncertainty_means_earlier_emptying() -> None:
    sd = np.array([0.1, 0.2, 0.4])
    fill = fill_at_collection(np.full(3, 220.0), np.full(3, 8.0), 7 / 3, np.exp(-1.2 * sd))
    assert np.all(np.diff(fill) < 0)


def test_sd_calibration() -> None:
    assert sd_calibration(0.8, 0.8) == pytest.approx(1.0)
    assert sd_calibration(0.8, 0.6) > 1  # el intervalo cubre menos de lo que dice: se ensancha
    assert sd_calibration(0.8, 0.9) < 1


def test_coverage_curve_peaks_at_last_sensor_that_pays() -> None:
    values = pd.DataFrame({"value_eur": [80.0, 60.0, 50.0, 10.0]})
    curve = coverage_curve(values, 54.6)
    assert curve["net_eur"].iloc[0] == 0
    assert int(curve.loc[curve["net_eur"].idxmax(), "k"]) == 2


def test_ranking_is_sorted_and_optimum_is_what_pays(published: dict[str, Any], ranking: pd.DataFrame) -> None:
    assert ranking["value_eur"].is_monotonic_decreasing
    assert len(ranking) == 90 and ranking["id"].is_unique
    pays = ranking.loc[ranking["value_eur"] > published["sensor_annual_cost_eur"], "id"].tolist()
    assert published["optimal"]["ids"] == pays
    assert published["optimal"]["n_sensors"] == len(pays)


def test_total_value_agrees_with_the_simulation(published: dict[str, Any]) -> None:
    """Dos caminos al ahorro de sensorizar los 90: la fórmula de S-26 y la simulación de S-23."""
    formula = published["all_sensors"]["value_eur"]
    simulated = published["backtest_check"]["sensor_saving_eur"]
    assert formula == pytest.approx(simulated, rel=0.3)
