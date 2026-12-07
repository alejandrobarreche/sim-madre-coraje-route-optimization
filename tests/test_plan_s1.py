from __future__ import annotations

import json

import numpy as np
import pandas as pd
import pytest

from madre_coraje.contracts import DailyPlan, ScenarioResult
from madre_coraje.io.paths import RESULTS
from madre_coraje.io.sensors import load_sensor_readings
from madre_coraje.params import WASTES, Params
from madre_coraje.routing.validate import ContainerInfo, validate_plan
from madre_coraje.selection.rule import overflow_probability, risk_horizon, sensor_selection
from madre_coraje.selection.sensors import SensorFillModel, fit_sensor_model

AT = pd.Timestamp("2026-11-23 06:00")


@pytest.fixture(scope="module")
def model(containers: pd.DataFrame, params: Params) -> SensorFillModel:
    return fit_sensor_model(load_sensor_readings(), containers, AT, params)


def test_overflow_probability_grows_with_forecast() -> None:
    probs = overflow_probability(np.array([60.0, 90.0, 100.0, 120.0]), np.array([5.0, 5.0, 5.0, 5.0]))
    assert probs[2] == pytest.approx(0.5)
    assert np.all(np.diff(probs) > 0)


def test_horizon_is_end_of_next_route(params: Params) -> None:
    assert risk_horizon(params, "TEX") == pd.Timestamp("2026-11-25 15:00")
    assert risk_horizon(params, "ACE") == pd.Timestamp("2026-11-30 15:00")


@pytest.mark.parametrize("waste", WASTES)
def test_full_or_saturated_containers_are_mandatory(
    model: SensorFillModel, params: Params, waste: str
) -> None:
    selection = sensor_selection(model, params, waste)  # type: ignore[arg-type]
    assert selection.loc[selection["saturated"], "overflow_prob"].eq(1).all()
    assert selection.loc[selection["level_pct"] >= 90, "mandatory"].all()
    assert (selection["load_kg"] <= selection["capacity_kg"] + 1e-9).all()
    assert (selection["load_kg"] >= selection["level_kg"] - 1e-9).all()
    assert selection["overflow_prob"].is_monotonic_decreasing


@pytest.mark.parametrize("waste", WASTES)
def test_published_s1_plans_are_feasible(
    waste: str, distances: pd.DataFrame, index: dict[str, ContainerInfo], params: Params
) -> None:
    plan = DailyPlan.model_validate(json.loads((RESULTS / "plans" / f"S1_{waste}.json").read_text()))
    report = validate_plan(plan, distances, index, params)
    assert report.ok, report.violations
    assert plan.date == params.planning.date
    scenario = ScenarioResult.model_validate(
        json.loads((RESULTS / "scenarios" / f"S1_{waste}.json").read_text())
    )
    visited = {s.container_id for t in plan.trips for s in t.stops}
    mandatory = {c.id for c in scenario.containers if c.overflow_prob is not None and c.overflow_prob >= 0.1}
    assert mandatory <= visited | set(plan.postponed), "obligatorio ni recogido ni aplazado"
    assert len(scenario.containers) == (60 if waste == "TEX" else 30)
