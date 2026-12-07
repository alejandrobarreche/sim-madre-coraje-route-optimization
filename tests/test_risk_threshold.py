from __future__ import annotations

import json

import pandas as pd
import pytest

from madre_coraje.economics.risk_threshold import (
    break_even_risk,
    choose_threshold,
    day_curve,
    validation_cost_curve,
    visit_cost,
)
from madre_coraje.estimation.plan_rule import model_selection
from madre_coraje.io.paths import RESULTS
from madre_coraje.params import WASTES, Params
from madre_coraje.pipeline import fill_model
from madre_coraje.planning import DayResult, plan_day
from madre_coraje.routing.validate import ContainerInfo, validate_plan
from madre_coraje.selection.rule import at_minute, risk_horizon

AT = pd.Timestamp("2026-11-23 06:00")


@pytest.fixture(scope="module")
def published() -> dict:  # type: ignore[type-arg]
    return json.loads((RESULTS / "risk_threshold.json").read_text())


@pytest.mark.parametrize("waste", WASTES)
def test_visit_cost_is_at_least_the_emptying_time(
    waste: str, containers: pd.DataFrame, distances: pd.DataFrame, params: Params
) -> None:
    costs = visit_cost(containers, distances, params, waste)  # type: ignore[arg-type]
    emptying = params.waste[waste].service_time_min * params.operations.driver_cost_eur_per_hour / 60
    assert len(costs) == (60 if waste == "TEX" else 30)
    assert (costs >= emptying - 1e-9).all()


def test_break_even_is_visit_cost_over_overflow_cost() -> None:
    assert break_even_risk(3.0, 30.0) == pytest.approx(0.1)
    assert break_even_risk(50.0, 20.0) == 1.0


def test_cost_curve_prices_false_alarms_and_misses() -> None:
    visits = pd.DataFrame({"p_overflow": [0.05, 0.15, 0.30, 0.80], "overflow": [False, True, False, True]})
    curve = validation_cost_curve(visits, [0.10, 0.20, 0.50], visit_cost_eur=2.0, overflow_cost_eur=30.0)
    assert curve.loc[0, ["false_alarms", "missed"]].tolist() == [1, 0]
    assert curve.loc[1, ["false_alarms", "missed"]].tolist() == [1, 1]
    assert curve["cost_eur"].tolist() == pytest.approx([2.0, 32.0, 30.0])
    assert choose_threshold(curve) == 0.10


def test_ties_choose_the_lowest_threshold() -> None:
    curve = pd.DataFrame({"threshold": [0.1, 0.2, 0.3], "cost_eur": [5.0, 4.0, 4.0]})
    assert choose_threshold(curve) == 0.2


@pytest.mark.parametrize("waste", WASTES)
def test_params_use_the_recommended_threshold(waste: str, params: Params, published: dict) -> None:  # type: ignore[type-arg]
    result = published["by_waste"][waste]
    assert params.policy.max_overflow_risk_s2[waste] == result["recommended"], (  # type: ignore[index]
        "params.yaml no usa el umbral que recomienda results/risk_threshold.json (S-03)"
    )
    assert result["day_at_recommended"]["postponed"] == 0


@pytest.mark.parametrize("waste", WASTES)
def test_day_curve_mandatory_never_grows_with_threshold(waste: str) -> None:
    curves = json.loads((RESULTS / "risk_threshold" / "curves.json").read_text())
    day = pd.DataFrame(curves[waste]["day"]).sort_values("threshold")
    assert day["mandatory"].is_monotonic_decreasing
    val = pd.DataFrame(curves[waste]["validation"]).sort_values("threshold")
    assert (val["anticipated"] + val["false_alarms"]).is_monotonic_decreasing


def test_every_plan_of_the_sweep_is_valid(
    containers: pd.DataFrame, distances: pd.DataFrame, index: dict[str, ContainerInfo], params: Params
) -> None:
    model = fill_model(AT)
    shift_end = at_minute(AT, params.operations.shift_end_min)
    days: list[DayResult] = []

    def plan_for(tau: float) -> DayResult:
        selection = model_selection(
            model,
            params,
            "ACE",
            at=AT,
            horizon=risk_horizon(params, "ACE"),
            shift_end=shift_end,
            threshold=tau,
        )
        day = plan_day(
            selection,
            containers,
            distances,
            params,
            waste="ACE",
            scenario="S2",
            date=params.planning.date,
            params_hash="test",
            fill_source="estimated",
        )
        days.append(day)
        return day

    curve = day_curve(plan_for, [0.01, 0.5], params.waste["ACE"].overflow_cost_eur)
    assert len(days) == 2
    for day in days:
        report = validate_plan(day.plan, distances, index, params)
        assert report.ok, report.violations
    assert curve["mandatory"].iloc[0] >= curve["mandatory"].iloc[1]
