from __future__ import annotations

import json

import pandas as pd
import pytest

from madre_coraje.diagnosis.fixed_policy import visits_in_year
from madre_coraje.economics.fixed_routes import fixed_route_summary, reconstruct_day
from madre_coraje.io.history import load_history
from madre_coraje.io.paths import RESULTS
from madre_coraje.params import Params, Solver
from madre_coraje.routing.validate import ContainerInfo, validate_plan

pytestmark = pytest.mark.slow


@pytest.fixture(scope="module")
def visits(containers: pd.DataFrame, params: Params) -> pd.DataFrame:
    return visits_in_year(load_history(), containers, params.validation_split.diagnosis_year)


@pytest.fixture(scope="module")
def fast(params: Params) -> Params:
    return params.model_copy(update={"solver": Solver(solution_limit=100, time_limit_s=30)})


def test_heaviest_textile_day_needs_two_trips(
    visits: pd.DataFrame, containers, distances, index: dict[str, ContainerInfo], fast: Params
) -> None:
    """10-nov-2025: 10 contenedores de textil y 2.120 kg (más que la carga útil de 1.400 kg)."""
    day = visits[(visits["tipo"] == "TEX") & (visits["fecha"] == "2025-11-10")]
    assert len(day) == 10
    plan = reconstruct_day(day, "TEX", containers, distances, fast)
    assert validate_plan(plan, distances, index, fast).ok
    assert len(plan.trips) == 2
    assert plan.kpis.kg == pytest.approx(day["kg_estimado"].sum(), abs=0.05)
    assert plan.kpis.cost_eur == pytest.approx(
        plan.kpis.km * fast.waste["TEX"].cost_per_km_eur
        + (plan.kpis.end_min - fast.operations.shift_start_min)
        / 60
        * fast.operations.driver_cost_eur_per_hour,
        abs=0.02,
    )


def test_summary_divides_cost_by_kg(params: Params) -> None:
    days = pd.DataFrame(
        {
            "tipo": ["TEX", "TEX"],
            "km": [10.0, 20.0],
            "hours": [2.0, 3.0],
            "trips": [1, 2],
            "kg": [1000.0, 1000.0],
            "route_cost_eur": [4.2, 8.4],
            "driver_cost_eur": [42.0, 63.0],
            "cost_eur": [46.2, 71.4],
            "overflows": [1, 2],
        }
    )
    summary = fixed_route_summary(days, params)["TEX"]
    assert summary["cost_per_kg_eur"] == pytest.approx(117.6 / 2000, abs=1e-4)
    assert summary["overflow_cost_eur"] == 3 * params.waste["TEX"].overflow_cost_eur
    assert summary["days_with_two_or_more_trips"] == 1


def test_published_figures_cover_every_2025_route_day(visits: pd.DataFrame) -> None:
    published = json.loads((RESULTS / "fixed_routes.json").read_text())
    for waste in ("TEX", "ACE"):
        assert published[waste]["route_days"] == visits.loc[visits["tipo"] == waste, "fecha"].nunique()
        assert published[waste]["cost_per_kg_eur"] < published[waste]["cost_per_kg_with_overflows_eur"]
