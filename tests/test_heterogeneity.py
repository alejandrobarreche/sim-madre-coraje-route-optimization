from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from madre_coraje.diagnosis.heterogeneity import (
    FAST,
    SLOW,
    censored_log_rates,
    fill_rates,
    heterogeneity_summary,
)
from madre_coraje.io.history import load_history
from madre_coraje.params import Params


def _synthetic_visits(rates: dict[str, float], capacity: float = 220, n: int = 40) -> pd.DataFrame:
    rng = np.random.default_rng(7)
    rows = []
    for cid, rate in rates.items():
        days = rng.choice([7, 14, 14, 14, 28], size=n)
        accumulated = rate * days * np.exp(rng.normal(0, 0.25, size=n))
        overflow = accumulated >= capacity
        for d, acc, over in zip(days, accumulated, overflow, strict=True):
            rows.append(
                {
                    "id": cid,
                    "dias_desde_ultima": int(d),
                    "kg_recogidos": capacity if over else acc,
                    "estado_observado": "desbordado" if over else "medio",
                    "capacidad_kg": capacity,
                }
            )
    return pd.DataFrame(rows)


def test_tobit_recovers_rates_that_naive_ratio_underestimates() -> None:
    truth = {"lento": 5.0, "medio": 12.0, "rapido": 25.0}
    visits = _synthetic_visits(truth)
    estimated = np.exp(censored_log_rates(visits))
    lognormal_mean = np.exp(0.25**2 / 2)
    for cid, rate in truth.items():
        assert estimated[cid] == pytest.approx(rate * lognormal_mean, rel=0.15), cid
    naive = visits.groupby("id")["kg_recogidos"].sum() / visits.groupby("id")["dias_desde_ultima"].sum()
    assert naive["rapido"] < 0.8 * truth["rapido"]


@pytest.fixture(scope="module")
def rates(containers: pd.DataFrame, params: Params) -> pd.DataFrame:
    periods = {w: wp.fixed_policy_period_days for w, wp in params.waste.items()}
    return fill_rates(load_history(), containers, params.validation_split.diagnosis_year, periods)


def test_containers_that_always_overflow_fill_before_the_visit(rates: pd.DataFrame) -> None:
    always = rates[rates["overflow_visits"] == rates["visits"]]
    assert not always.empty
    assert (always["group"] == FAST).all()
    assert (always["kg_per_day"] > 1.3 * always["kg_per_day_naive"]).all()
    never = rates[rates["overflow_visits"] == 0]
    # ±15 %: los de colegio cambian mucho de ritmo en vacaciones y la media log no es la aritmética
    assert (never["kg_per_day"] / never["kg_per_day_naive"]).between(0.85, 1.15).all()


def test_slow_containers_explain_the_near_empty_visits(rates: pd.DataFrame) -> None:
    summary = heterogeneity_summary(rates)
    for waste in ("TEX", "ACE"):
        assert summary[waste]["fast_containers"] > 0
        assert summary[waste]["slow_containers"] > 0
        assert summary[waste]["kg_per_day_ratio"] > 3
        near_empty = rates[(rates["tipo"] == waste) & (rates["near_empty_visits"] > 0)]
        assert (near_empty["group"] == SLOW).mean() >= 0.9


def test_tobit_converges_to_a_stationary_point_with_tight_tolerance() -> None:
    """El gradiente analítico lleva al mismo óptimo en cualquier máquina (comprobación del CI)."""
    visits = _synthetic_visits({"a": 6.0, "b": 18.0, "c": 30.0})
    first = censored_log_rates(visits)
    second = censored_log_rates(visits.sample(frac=1.0, random_state=1))
    assert np.allclose(first.sort_index(), second.sort_index(), atol=1e-7)
