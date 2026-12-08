from __future__ import annotations

import math

import pandas as pd
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from madre_coraje.params import min_to_hhmm
from madre_coraje.routing.validate import validate_plan
from tests.plan_factory import build_plan


@pytest.fixture(scope="module")
def barrios(containers: pd.DataFrame) -> dict[str, str]:
    return dict(zip(containers["id"], containers["barrio"], strict=True))


def ids(containers: pd.DataFrame, waste: str, restricted: bool | None = None) -> list[str]:
    mask = containers["tipo"] == waste
    if restricted is not None:
        mask &= containers["zona_restringida"] == restricted
    return containers.loc[mask, "id"].tolist()


def check(plan, distances, index, params):
    return validate_plan(plan, distances, index, params)


def test_feasible_two_trip_plan(containers, distances, index, params, barrios) -> None:
    tex = ids(containers, "TEX", restricted=False)
    plan = build_plan(
        "TEX",
        [[(c, 150) for c in tex[:6]], [(c, 150) for c in tex[6:10]]],
        distances,
        barrios,
        params,
    )
    report = check(plan, distances, index, params)
    assert report.ok, report.violations


def test_overload_is_detected(containers, distances, index, params, barrios) -> None:
    tex = ids(containers, "TEX", restricted=False)
    plan = build_plan("TEX", [[(c, 220) for c in tex[:7]]], distances, barrios, params)
    assert any("capacidad" in v for v in check(plan, distances, index, params).violations)


def test_restricted_after_11_is_detected(containers, distances, index, params, barrios) -> None:
    far = ids(containers, "TEX", restricted=False)
    centro = ids(containers, "TEX", restricted=True)
    trips = [[(c, 20) for c in far[i : i + 5]] for i in range(0, 30, 5)] + [[(centro[0], 20)]]
    plan = build_plan("TEX", trips, distances, barrios, params)
    assert any("zona restringida" in v for v in check(plan, distances, index, params).violations)


def test_restricted_arrival_before_end_may_finish_after(
    containers, distances, index, params, barrios
) -> None:
    # S-07: basta con llegar antes del cierre de la ventana, aunque el vaciado acabe después
    centro = ids(containers, "TEX", restricted=True)[0]
    arrival = build_plan("TEX", [[(centro, 20)]], distances, barrios, params).trips[0].stops[0].arrival_min
    close = math.ceil(arrival)
    assert close < arrival + params.waste["TEX"].service_time_min
    ops = params.operations.model_copy(update={"restricted_window_end": min_to_hhmm(close)})
    tight = params.model_copy(update={"operations": ops})
    plan = build_plan("TEX", [[(centro, 20)]], distances, barrios, tight)
    report = check(plan, distances, index, tight)
    assert report.ok, report.violations
    late = tight.model_copy(
        update={"operations": ops.model_copy(update={"restricted_window_end": min_to_hhmm(close - 2)})}
    )
    assert any("zona restringida" in v for v in check(plan, distances, index, late).violations)


def test_shift_overrun_is_detected(containers, distances, index, params, barrios) -> None:
    tex = ids(containers, "TEX", restricted=False)
    plan = build_plan("TEX", [[(c, 1)] for c in tex[:20]], distances, barrios, params)
    assert any("Jornada" in v for v in check(plan, distances, index, params).violations)


def test_duplicate_and_wrong_waste_are_detected(containers, distances, index, params, barrios) -> None:
    tex = ids(containers, "TEX", restricted=False)
    ace = ids(containers, "ACE")
    plan = build_plan("TEX", [[(tex[0], 10), (ace[0], 10)], [(tex[0], 10)]], distances, barrios, params)
    violations = check(plan, distances, index, params).violations
    assert any("más de una vez" in v for v in violations)
    assert any("en un plan TEX" in v for v in violations)


def test_tampered_times_are_detected(containers, distances, index, params, barrios) -> None:
    tex = ids(containers, "TEX", restricted=False)
    plan = build_plan("TEX", [[(c, 50) for c in tex[:3]]], distances, barrios, params)
    trip = plan.trips[0]
    early = trip.stops[1].model_copy(update={"arrival_min": trip.stops[1].arrival_min - 15})
    forged = plan.model_copy(
        update={"trips": [trip.model_copy(update={"stops": [trip.stops[0], early, trip.stops[2]]})]}
    )
    assert any("llegada" in v for v in check(forged, distances, index, params).violations)


def test_visited_and_postponed_conflict(containers, distances, index, params, barrios) -> None:
    tex = ids(containers, "TEX", restricted=False)
    plan = build_plan("TEX", [[(tex[0], 10)]], distances, barrios, params, postponed=[tex[0]])
    assert any("aplazados" in v for v in check(plan, distances, index, params).violations)


@settings(max_examples=40, deadline=None)
@given(data=st.data())
def test_recomputed_km_matches_factory(data, containers, distances, index, params, barrios) -> None:
    pool = ids(containers, "ACE")
    seq = data.draw(st.lists(st.sampled_from(pool), min_size=1, max_size=8, unique=True))
    plan = build_plan("ACE", [[(c, 10) for c in seq]], distances, barrios, params)
    report = check(plan, distances, index, params)
    assert report.recomputed_km == pytest.approx(plan.kpis.km)
