from __future__ import annotations

import json

import pandas as pd
import pytest

from madre_coraje.contracts import DailyPlan, ScenarioResult
from madre_coraje.estimation.fill_model import FillModel
from madre_coraje.estimation.plan_rule import model_selection
from madre_coraje.evaluation import sensor_check, sensor_check_summary
from madre_coraje.io.paths import RESULTS
from madre_coraje.params import WASTES, Params
from madre_coraje.pipeline import fill_model
from madre_coraje.routing.validate import ContainerInfo, validate_plan
from madre_coraje.selection.rule import at_minute, risk_horizon

AT = pd.Timestamp("2026-11-23 06:00")


@pytest.fixture(scope="module")
def model() -> FillModel:
    return fill_model(AT)


@pytest.mark.parametrize("waste", WASTES)
def test_model_selection_follows_s20(model: FillModel, params: Params, waste: str) -> None:
    shift_end = at_minute(AT, params.operations.shift_end_min)
    sel = model_selection(
        model,
        params,
        waste,  # type: ignore[arg-type]
        at=AT,
        horizon=risk_horizon(params, waste),  # type: ignore[arg-type]
        shift_end=shift_end,
    )
    assert len(sel) == (60 if waste == "TEX" else 30)
    assert (sel["load_kg"] <= sel["capacity_kg"] + 1e-9).all()
    assert (sel["load_kg"] >= sel["level_kg"] - 1e-9).all()
    assert (sel["level_low_pct"] <= sel["level_pct"] + 1e-9).all()
    assert (sel["level_pct"] <= sel["level_high_pct"] + 1e-9).all()
    assert sel["mandatory"].eq(sel["overflow_prob"] >= params.policy.max_overflow_risk_s2[waste]).all()
    assert sel["overflow_prob"].is_monotonic_decreasing


@pytest.mark.parametrize("waste", WASTES)
def test_published_s2_plans_are_feasible(
    waste: str, distances: pd.DataFrame, index: dict[str, ContainerInfo], params: Params
) -> None:
    plan = DailyPlan.model_validate(json.loads((RESULTS / "plans" / f"S2_{waste}.json").read_text()))
    report = validate_plan(plan, distances, index, params)
    assert report.ok, report.violations
    assert plan.scenario == "S2"
    assert plan.date == params.planning.date
    scenario = ScenarioResult.model_validate(
        json.loads((RESULTS / "scenarios" / f"S2_{waste}.json").read_text())
    )
    visited = {s.container_id for t in plan.trips for s in t.stops}
    tau = params.policy.max_overflow_risk_s2[waste]
    mandatory = {c.id for c in scenario.containers if c.overflow_prob is not None and c.overflow_prob >= tau}
    assert mandatory <= visited | set(plan.postponed), "obligatorio ni recogido ni aplazado"
    assert {c.fill_source for c in scenario.containers} == {"estimated"}
    assert len(scenario.containers) == (60 if waste == "TEX" else 30)


def test_sensor_check_measures_error_only_on_exact_readings() -> None:
    estimates = pd.DataFrame(
        {
            "tipo": ["TEX"] * 4,
            "barrio": ["Centro"] * 4,
            "capacity_kg": [200.0] * 4,
            "kg_mean": [100.0, 50.0, 80.0, 150.0],
            "kg_low": [80.0, 40.0, 60.0, 120.0],
            "kg_high": [120.0, 55.0, 100.0, 180.0],
        },
        index=pd.Index(["A", "B", "C", "D"], name="id"),
    )
    readings = pd.Series({"A": 50.0, "B": 30.0, "D": 100.0})  # C sin lectura, D saturado
    decisions = pd.DataFrame(
        {
            "p_s1": [0.5, 0.0, 0.2, 1.0],
            "p_s2": [0.3, 0.0, 0.0, 0.9],
            "s1_collects": [True, False, True, True],
            "s2_collects": [True, False, False, True],
        },
        index=estimates.index,
    )
    table = sensor_check(estimates, readings, decisions)
    assert table.at["A", "error_kg"] == pytest.approx(0.0)
    assert table.at["B", "error_kg"] == pytest.approx(-10.0)
    assert table["error_kg"].notna().sum() == 2
    assert bool(table.at["D", "sensor_saturated"])
    assert list(table["decision"]) == ["ambos", "ninguno", "solo S1", "ambos"]
    summary = sensor_check_summary(table)["TEX"]
    assert summary["mae_kg"] == pytest.approx(5.0)
    assert summary["coverage"] == pytest.approx(0.5)
    assert summary["expected_overflows_by_sensors"] == pytest.approx(0.2)
    assert summary["worst"] == {"id": "B", "error_kg": -10.0}
