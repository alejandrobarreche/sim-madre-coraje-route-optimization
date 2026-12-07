"""Modelo de llenado del escenario 2 (#14): recupera parámetros conocidos y respeta el corte temporal."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest
from scipy import optimize

from madre_coraje.estimation import fill_model as fm
from madre_coraje.estimation.eda import eda_summary, interval_rates
from madre_coraje.io.history import load_history
from madre_coraje.io.network import load_containers

ANCHOR = 8 / 24
LEVEL = 0.8
CAPACITY = {"TEX": 220.0, "ACE": 130.0}
PERIOD = {"TEX": 14, "ACE": 28}
TRUE = {
    "TEX": {"rate": 13.0, "sigma": 0.2, "tau": 0.4, "beta": 0.05},
    "ACE": {"rate": 4.0, "sigma": 0.12, "tau": 0.35, "beta": 0.04},
}
TRUE_MONTH = np.log([1.1, 0.9, 1.0, 1.2, 1.15, 1.05, 0.85, 0.7, 1.0, 1.25, 1.0, 0.9])
TRUE_MONTH -= TRUE_MONTH.mean()
SPLIT = pd.Timestamp("2026-06-30")


def _simulate(seed: int = 7, n: int = 30) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Histórico sintético con el proceso que supone el modelo, censura en la capacidad y 5 % sin peso."""
    rng = np.random.default_rng(seed)
    cal = fm.Calendar()
    containers, visits = [], []
    for waste, true in TRUE.items():
        for k in range(n):
            cid = f"{waste}-{k + 1:03d}"
            u = rng.normal(0, true["tau"])
            containers.append(
                {
                    "id": cid,
                    "tipo": waste,
                    "ubicacion": "calle",
                    "capacidad_kg": CAPACITY[waste],
                    "fecha_alta": pd.Timestamp("2024-11-01"),
                }
            )
            weights = np.exp(TRUE_MONTH[cal.month] + true["beta"] * cal.trend_years)
            day = pd.Timestamp("2024-11-01") + pd.Timedelta(days=int(rng.integers(3, PERIOD[waste] + 1)))
            last = pd.Timestamp("2024-11-01")
            while day <= pd.Timestamp("2026-11-20"):
                gap = (day - last).days
                ov = fm.Calendar.overlap(
                    cal, np.array([fm._days(last) + ANCHOR]), np.array([fm._days(day) + ANCHOR])
                )
                exposure = float((ov @ weights)[0])
                acc = true["rate"] * np.exp(u) * exposure * np.exp(rng.normal(0, true["sigma"]))
                fill = acc / CAPACITY[waste]
                state = (
                    "desbordado"
                    if fill >= 1
                    else "lleno"
                    if fill >= 0.75
                    else "medio"
                    if fill >= 0.25
                    else "casi vacío"
                )
                kg = min(acc, CAPACITY[waste])
                visits.append(
                    {
                        "fecha": day,
                        "id": cid,
                        "tipo": waste,
                        "true_kg": acc,
                        "kg_recogidos": np.nan if rng.random() < 0.05 else round(kg, 1),
                        "estado_observado": state,
                        "dias_desde_ultima": gap,
                    }
                )
                last, day = day, day + pd.Timedelta(days=PERIOD[waste])
    return pd.DataFrame(visits), pd.DataFrame(containers)


@pytest.fixture(scope="module")
def synthetic() -> tuple[pd.DataFrame, pd.DataFrame, fm.FillModel]:
    history, containers = _simulate()
    model = fm.fit_fill_model(history.drop(columns="true_kg"), containers, SPLIT, ANCHOR, 1.0)
    return history, containers, model


@pytest.mark.parametrize("waste", ["TEX", "ACE"])
def test_recovers_known_parameters_despite_censoring(synthetic, waste: str) -> None:
    history, _, model = synthetic
    fit, true = model.fits[waste], TRUE[waste]
    p = fit.params
    assert (
        history[(history["tipo"] == waste) & (history["fecha"] <= SPLIT)]["estado_observado"]
        .eq("desbordado")
        .mean()
        > 0.05
    )
    assert fit.sigma == pytest.approx(true["sigma"], rel=0.15)
    assert fit.tau == pytest.approx(true["tau"], rel=0.35)
    assert float(p["beta"]) == pytest.approx(true["beta"], abs=0.04)
    assert np.abs(p["month"] - TRUE_MONTH).max() < 0.08


def test_prediction_interval_covers_its_level_out_of_sample(synthetic) -> None:
    history, _, model = synthetic
    test = history[(history["fecha"] > SPLIT) & (history["true_kg"] < history["id"].str[:3].map(CAPACITY))]
    end = pd.DatetimeIndex(test["fecha"]) + pd.Timedelta(days=ANCHOR)
    start = end - pd.to_timedelta(test["dias_desde_ultima"].to_numpy(), unit="D")
    pred = model.accumulation(test["id"].tolist(), start, end, LEVEL)
    inside = (test["true_kg"].to_numpy() >= pred["kg_low"]) & (test["true_kg"].to_numpy() <= pred["kg_high"])
    assert inside.mean() == pytest.approx(LEVEL, abs=0.06)


def test_visits_after_cutoff_do_not_change_the_fit(synthetic) -> None:
    history, containers, model = synthetic
    tampered = history.drop(columns="true_kg").copy()
    after = tampered["fecha"] > SPLIT
    tampered.loc[after, "kg_recogidos"] = 1.0
    tampered.loc[after, "estado_observado"] = "casi vacío"
    again = fm.fit_fill_model(tampered, containers, SPLIT, ANCHOR, 1.0)
    for waste in ("TEX", "ACE"):
        np.testing.assert_allclose(again.fits[waste].theta, model.fits[waste].theta)


def test_container_without_history_falls_back_to_its_prior(synthetic) -> None:
    history, containers, _ = synthetic
    newcomer = containers.iloc[[0]].assign(id="TEX-099", fecha_alta=pd.Timestamp("2026-09-01"))
    model = fm.fit_fill_model(
        history.drop(columns="true_kg"), pd.concat([containers, newcomer]), SPLIT, ANCHOR, 1.0
    )
    fit = model.fits["TEX"]
    i = fit.containers.index("TEX-099")
    assert fit.params["u"][i] == pytest.approx(0, abs=1e-6)
    assert fit.post_var[i] == pytest.approx(fit.tau**2, rel=1e-6)
    assert model.last_emptied["TEX-099"] == pd.Timestamp("2026-09-01 08:00")


def test_analytic_gradient_matches_finite_differences(synthetic) -> None:
    _, _, model = synthetic
    fit = model.fits["ACE"]
    x = fit.theta + np.random.default_rng(1).normal(0, 0.05, fit.theta.size)

    def f(t: np.ndarray) -> float:
        return fm._neg_log_post(t, model.cal, fit.design, 0.4, 1.0)[0]

    def g(t: np.ndarray) -> np.ndarray:
        return fm._neg_log_post(t, model.cal, fit.design, 0.4, 1.0)[1]

    assert optimize.check_grad(f, g, x, epsilon=1e-6) < 1e-2 * np.abs(g(x)).max()


def test_overlap_splits_partial_days() -> None:
    cal = fm.Calendar()
    m = cal.overlap(np.array([10.25, 3.0]), np.array([12.5, 4.0])).toarray()
    assert m[0, 10:13].tolist() == [0.75, 1.0, 0.5]
    assert m[0].sum() == pytest.approx(2.25)
    assert m[1, 3] == 1.0 and m[1].sum() == 1.0


@pytest.fixture(scope="module")
def real(containers: pd.DataFrame) -> fm.FillModel:
    return fm.fit_fill_model(load_history(), containers, pd.Timestamp("2026-11-23"), ANCHOR, 1.0)


def test_real_history_shows_the_seasonality_of_the_case(real: fm.FillModel) -> None:
    """ENUNCIADO#condiciones-de-cada-escenario: la ropa cae en agosto; el aceite sube en mayo y enero."""
    tex, ace = real.summary()["TEX"], real.summary()["ACE"]
    assert min(tex["monthly_factor"], key=tex["monthly_factor"].get) == "8"
    assert max(ace["monthly_factor"], key=ace["monthly_factor"].get) == "5"
    assert ace["monthly_factor"]["1"] > 1.15
    assert tex["school_break_factor"] < 0.5
    assert tex["yearly_growth"] > 0 and ace["yearly_growth"] > 0


def test_censoring_raises_the_peaks_above_the_descriptive_index(real: fm.FillModel) -> None:
    """El índice de #13 ignora la censura (S-15): el modelo debe dar picos al menos igual de altos."""
    eda = eda_summary(interval_rates(load_history(), load_containers()))["monthly_index"]
    model = real.summary()
    assert model["TEX"]["monthly_factor"]["10"] >= eda["TEX"]["10"]
    assert model["ACE"]["monthly_factor"]["5"] >= eda["ACE"]["5"]


def test_state_is_coherent_and_short_histories_are_less_certain(real: fm.FillModel) -> None:
    at = pd.Timestamp("2026-11-23 06:00")
    state = real.state(at, pd.Timestamp("2026-11-25 15:00"), LEVEL)
    assert (state["kg_low"] <= state["kg_high"]).all()
    assert (state["kg_mean"] <= state["capacity_kg"] + 1e-9).all()
    assert state["p_overflow"].between(0, 1).all()
    assert (state["p_overflow"] >= state["p_full_now"] - 1e-12).all()
    assert (state["last_emptied"] <= at).all()
    tex = real.fits["TEX"]
    var = pd.Series(tex.post_var, index=tex.containers)
    assert var["TEX-060"] > var.median() * 3
