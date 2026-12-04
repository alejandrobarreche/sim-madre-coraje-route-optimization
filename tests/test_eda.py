"""Lo que mueve el llenado (ENUNCIADO#condiciones-de-cada-escenario) se ve en el histórico, sin sensores."""

from __future__ import annotations

import pandas as pd
import pytest

from madre_coraje.estimation.eda import eda_summary, interval_rates, monthly_index
from madre_coraje.io.history import load_history


@pytest.fixture(scope="module")
def rates(containers: pd.DataFrame) -> pd.DataFrame:
    return interval_rates(load_history(), containers)


@pytest.fixture(scope="module")
def summary(rates: pd.DataFrame) -> dict:
    return eda_summary(rates)


def test_relative_rate_averages_one_per_container(rates: pd.DataFrame) -> None:
    per_container = rates.groupby("id")["relative"].mean().dropna()
    assert per_container.round(6).eq(1).all()


def test_textile_drops_in_august_and_peaks_in_spring_and_autumn(summary: dict) -> None:
    tex = summary["monthly_index"]["TEX"]
    assert tex["8"] == min(tex.values())
    assert tex["10"] > 1.1
    assert max(tex["4"], tex["5"]) > 1.1


def test_school_containers_almost_stop_in_summer(summary: dict) -> None:
    school = summary["school_index_tex"]
    assert school["7"] < 0.5
    assert school["8"] < 0.5


def test_oil_rises_after_christmas_and_in_may(summary: dict) -> None:
    ace = summary["monthly_index"]["ACE"]
    assert ace["1"] > 1.1
    assert ace["5"] == max(ace.values())
    assert summary["monthly_overflow_share"]["ACE"]["5"] > summary["monthly_overflow_share"]["ACE"]["8"]


def test_volume_grows_year_on_year(summary: dict) -> None:
    for waste in ("TEX", "ACE"):
        assert 0 < summary["yearly_growth"][waste] < 0.1


def test_monthly_index_counts_every_visit(rates: pd.DataFrame) -> None:
    table = monthly_index(rates)
    assert table["visits"].sum() == len(rates)
