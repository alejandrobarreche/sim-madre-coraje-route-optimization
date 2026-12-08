from __future__ import annotations

import json
from typing import Any

import pandas as pd
import pytest

from madre_coraje.economics.comparison import MONTHS_PER_YEAR
from madre_coraje.io.paths import RESULTS
from madre_coraje.params import Params, load_params
from madre_coraje.sensitivity.analysis import analyse, bisect, decide, get_value, override

VALUES = pd.DataFrame({"id": ["A", "B", "C"], "value_eur": [80.0, 60.0, 20.0]})


@pytest.fixture(scope="module")
def published() -> dict[str, Any]:
    return json.loads((RESULTS / "sensitivity.json").read_text())


def fixed(_: Params) -> pd.DataFrame:
    return VALUES


def test_override_changes_only_the_path() -> None:
    params = load_params()
    changed = override(params, "policy.max_overflow_risk_s2.TEX", 0.2)
    assert get_value(changed, "policy.max_overflow_risk_s2.TEX") == 0.2
    assert changed.policy.max_overflow_risk_s2["ACE"] == params.policy.max_overflow_risk_s2["ACE"]
    assert changed.sensors == params.sensors


def test_override_rejects_unknown_parameter() -> None:
    with pytest.raises(KeyError):
        override(load_params(), "sensors.precio", 1.0)


def test_bisect_lands_on_the_changed_side_within_tolerance() -> None:
    value = bisect(lambda v: v >= 3.7, inside=0.0, outside=10.0, tol=1e-3)
    assert 3.7 <= value <= 3.7 + 1e-3


def test_decide_keeps_the_sensors_worth_more_than_their_cost() -> None:
    params = load_params()  # coste anual 165/5 + 12 · 1,80 = 54,6 €
    d = decide(VALUES, params)
    assert d.n_sensors == 2
    assert d.ids == ("A", "B")
    assert d.net_saving_eur == pytest.approx(80 + 60 - 2 * 54.6)
    assert not d.all_sensors


def test_install_threshold_matches_closed_form() -> None:
    params = load_params()
    s = params.sensors
    result = analyse(
        fixed, params, ["sensors.install_cost_eur"], relative_range=0.9, grid_points=41, tolerance=1e-5
    )
    # B deja de compensar cuando 165/5 sube hasta 60 − cuota: instalación = (60 − 12 · cuota) · vida útil
    expected = (60 - MONTHS_PER_YEAR * s.monthly_cost_eur) * s.lifetime_years
    up = next(t for t in result["thresholds"] if t["decision"] == "n_sensors" and t["direction"] == "up")
    assert up["value"] == pytest.approx(expected, abs=1e-5 * s.install_cost_eur)
    assert up["n_sensors_after"] == 1


def test_published_base_is_the_partial_sensors_decision(published: dict[str, Any]) -> None:
    partial = json.loads((RESULTS / "partial_sensors.json").read_text())
    assert published["base"]["n_sensors"] == partial["optimal"]["n_sensors"]
    assert published["base"]["ids"] == partial["optimal"]["ids"]


def test_published_thresholds_change_the_decision(published: dict[str, Any]) -> None:
    base = published["base"]["n_sensors"]
    for t in published["thresholds"]:
        if t["decision"] == "any_sensor":
            assert (t["n_sensors_after"] > 0) != (base > 0)
        elif t["decision"] == "n_sensors":
            assert t["n_sensors_after"] != base
        assert abs(t["change_pct"]) <= published["relative_range"] * 100 + 1e-9
