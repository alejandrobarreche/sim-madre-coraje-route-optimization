"""Validación temporal del escenario 2 (ENUNCIADO#que-teneis-que-responder-y-exponer (3), S-19)."""

from __future__ import annotations

import pandas as pd
import pytest

from madre_coraje.estimation.validation import CURVE_THRESHOLDS, confusion, predict_visits, validation_summary
from madre_coraje.io.history import load_history
from madre_coraje.params import Params
from madre_coraje.pipeline import fill_model


@pytest.fixture(scope="module")
def visits(params: Params, containers: pd.DataFrame) -> pd.DataFrame:
    model = fill_model(pd.Timestamp(params.validation_split.train_until))
    return predict_visits(model, load_history(), containers, params.estimation.interval_level)


@pytest.fixture(scope="module")
def summary(visits: pd.DataFrame, params: Params) -> dict:
    return validation_summary(visits, params.policy.max_overflow_risk_s2, params.estimation.interval_level)


def test_model_only_sees_visits_up_to_the_cutoff(params: Params) -> None:
    cutoff = pd.Timestamp(params.validation_split.train_until)
    model = fill_model(cutoff)
    history = load_history()
    trained = sum(len(fit.design.group) for fit in model.fits.values())
    assert model.until == cutoff
    assert trained == int((history["fecha"] <= cutoff).sum())


def test_test_set_is_every_visit_after_the_cutoff(visits: pd.DataFrame, params: Params) -> None:
    history = load_history()
    cutoff = pd.Timestamp(params.validation_split.train_until)
    assert len(visits) == int((history["fecha"] > cutoff).sum())
    assert visits["fecha"].min() > cutoff


def test_confusion_matrix_accounts_for_every_test_visit(summary: dict, visits: pd.DataFrame) -> None:
    for waste, block in summary["by_waste"].items():
        assert sum(block["confusion"].values()) == int((visits["tipo"] == waste).sum())
        assert block["confusion"]["anticipated"] + block["confusion"]["missed"] == block["overflows"]


def test_published_mae_matches_a_recomputation_from_the_rows(summary: dict, visits: pd.DataFrame) -> None:
    for waste, block in summary["by_waste"].items():
        rows = visits[(visits["tipo"] == waste) & visits["kg_recogidos"].notna()]
        rows = rows[rows["estado_observado"] != "desbordado"]
        assert block["visits"] == len(rows)
        assert block["mae_kg"] == pytest.approx(
            (rows["kg_pred"] - rows["kg_recogidos"]).abs().mean(), abs=0.005
        )


def test_higher_thresholds_never_raise_more_alarms(visits: pd.DataFrame) -> None:
    for _, group in visits.groupby("tipo"):
        alarms = [
            confusion(group, t)["anticipated"] + confusion(group, t)["false_alarms"] for t in CURVE_THRESHOLDS
        ]
        assert alarms == sorted(alarms, reverse=True)


def test_model_beats_the_naive_reference(summary: dict) -> None:
    for block in summary["by_waste"].values():
        assert block["mae_kg"] < block["mae_naive_kg"]
