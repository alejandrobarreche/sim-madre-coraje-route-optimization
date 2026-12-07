from __future__ import annotations

import ast
import datetime as dt
import json
import operator
import re
from typing import Any

import numpy as np
import pandas as pd
import pytest
from openpyxl import load_workbook

from madre_coraje.economics import backtest as bt
from madre_coraje.economics.backtest import Truth, next_route_day, reconstruct_deposits
from madre_coraje.economics.comparison import seasonal_factor, sensor_annual_cost
from madre_coraje.estimation.fill_model import fit_fill_model
from madre_coraje.exports.comparison_workbook import RESULT_CELLS
from madre_coraje.io.history import load_history
from madre_coraje.io.paths import RESULTS
from madre_coraje.io.sensors import load_sensor_readings
from madre_coraje.params import Params, hhmm_to_min
from madre_coraje.routing.validate import ContainerInfo, validate_plan

WORKBOOK = RESULTS / "exports" / "comparativa_sensores.xlsx"


@pytest.fixture(scope="module")
def published() -> dict[str, Any]:
    return json.loads((RESULTS / "economics.json").read_text())


def test_truth_counts_one_overflow_episode_until_emptied() -> None:
    truth = Truth(pd.Series({"A": 90.0}), pd.Series({"A": 200.0}))
    _, n = truth.advance(pd.Series({"A": 20.0}), {})
    assert n == 1 and truth.level_pct["A"] == 100.0
    _, n = truth.advance(pd.Series({"A": 20.0}), {})
    assert n == 0  # sigue desbordado: el mismo episodio
    # visita a las 12:00 (un cuarto del día desde las 06:00): recoge la capacidad, se vacía
    collected, n = truth.advance(pd.Series({"A": 40.0}), {"A": 12 * 60})
    assert n == 0
    assert collected["A"] == pytest.approx(200.0)
    assert truth.level_pct["A"] == pytest.approx(30.0)
    assert not truth.overflowing["A"]


def test_truth_collects_what_entered_before_arrival() -> None:
    truth = Truth(pd.Series({"A": 50.0}), pd.Series({"A": 100.0}))
    collected, n = truth.advance(pd.Series({"A": 24.0}), {"A": 6 * 60 + 360})
    assert n == 0
    assert collected["A"] == pytest.approx(56.0)
    assert truth.level_pct["A"] == pytest.approx(18.0)


def test_next_route_day_wraps_the_week() -> None:
    assert next_route_day(dt.date(2026, 11, 23), [0, 2, 4]) == dt.date(2026, 11, 25)
    assert next_route_day(dt.date(2026, 11, 27), [0, 2, 4]) == dt.date(2026, 11, 30)
    assert next_route_day(dt.date(2026, 11, 23), [0]) == dt.date(2026, 11, 30)


def test_deposits_telescope_to_the_reading_difference(containers: pd.DataFrame, params: Params) -> None:
    readings = load_sensor_readings()
    start, end = dt.date(2026, 10, 12), dt.date(2026, 10, 18)
    dep = reconstruct_deposits(readings, containers, params, start, end)
    assert len(dep.pct) == 7
    assert dep.from_rate.to_numpy().mean() < 0.5
    grid = readings.pivot_table(index="fecha_hora", columns="id", values="nivel_pct")
    # en un contenedor sin vaciado ni huecos ni saturación, la suma de depósitos es la diferencia de lecturas
    first, last = pd.Timestamp(f"{start} 06:00"), pd.Timestamp(f"{end + dt.timedelta(days=1)} 06:00")
    for cid in dep.pct.columns:
        if dep.from_rate[cid].any():
            continue
        assert dep.pct[cid].sum() == pytest.approx(grid.at[last, cid] - grid.at[first, cid], abs=1e-6)


def test_seasonal_factor_is_one_for_a_flat_profile() -> None:
    flat = {str(m): 1.3 for m in range(1, 13)}
    assert seasonal_factor(flat, dt.date(2026, 10, 12), dt.date(2026, 11, 22)) == pytest.approx(1.0)
    peak = {**flat, "10": 2.6, "11": 2.6}
    assert seasonal_factor(peak, dt.date(2026, 10, 12), dt.date(2026, 11, 22)) < 1


def test_sensor_cost_is_straight_line(params: Params) -> None:
    assert sensor_annual_cost(params, 90) == pytest.approx(90 * (165 / 5 + 12 * 1.80))


def test_short_backtest_plans_are_valid(
    containers: pd.DataFrame, distances: pd.DataFrame, index: dict[str, ContainerInfo], params: Params
) -> None:
    start, end = dt.date(2026, 10, 12), dt.date(2026, 10, 14)
    fast = bt.backtest_params(params)
    deposits = reconstruct_deposits(load_sensor_readings(), containers, params, start, end)
    model = fit_fill_model(
        load_history(),
        containers,
        pd.Timestamp(start) - pd.Timedelta(days=1),
        hhmm_to_min(params.operations.shift_start) / (24 * 60),
        params.estimation.location_prior_sd_log,
    )
    inputs = bt.BacktestInputs(
        fast, containers, distances, load_sensor_readings(), load_history(), model, deposits
    )
    plans = []

    def recording(factory: bt.PlannerFactory) -> bt.PlannerFactory:
        def make(inp: bt.BacktestInputs) -> bt.Planner:
            inner = factory(inp)

            def plan(day: dt.date, waste: Any, truth: Truth) -> Any:
                result = inner(day, waste, truth)
                if result is not None:
                    plans.append(result)
                return result

            return plan

        return make

    days = bt.run_backtest(
        inputs,
        {
            p: recording(f)
            for p, f in (("fixed", bt.fixed_planner), ("S1", bt.s1_planner), ("S2", bt.s2_planner))
        },
    )
    assert set(days["policy"]) == {"fixed", "S1", "S2"}
    assert plans
    for plan in plans:
        report = validate_plan(plan, distances, index, fast)
        assert report.ok, report.violations


def test_published_annual_comparison_is_consistent(published: dict[str, Any], params: Params) -> None:
    annual = published["annual"]
    assert annual["sensor_annual_cost_eur"] == pytest.approx(sensor_annual_cost(params, 90))
    s1, s2 = annual["by_policy"]["S1"]["total_cost_eur"], annual["by_policy"]["S2"]["total_cost_eur"]
    assert annual["sensor_saving_eur"] == pytest.approx(s2 - s1, abs=0.02)
    assert annual["sensors_pay_off"] == (annual["sensor_balance_eur"] > 0)
    for policy in ("S1", "S2"):
        for waste in ("TEX", "ACE"):
            assert published["window"][policy][waste]["postponed"] == 0


# --- Excel: evaluador mínimo de las fórmulas del libro (+ − × /, paréntesis, IF y referencias) ---

_OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}
_REF = re.compile(r"(?:(?P<sheet>[A-Za-zÁ-ú]+)!)?\$?(?P<col>[A-Z])\$?(?P<row>\d+)")


def _evaluate(wb: Any, sheet: str, cell: str) -> Any:
    value = wb[sheet][cell].value
    if not (isinstance(value, str) and value.startswith("=")):
        return value
    formula = value[1:]
    if formula.startswith("IF("):
        cond, yes, no = formula[3:-1].split(",")
        left, right = cond.split(">")
        return yes.strip('"') if _expr(wb, sheet, left) > _expr(wb, sheet, right) else no.strip('"')
    return _expr(wb, sheet, formula)


def _expr(wb: Any, sheet: str, text: str) -> float:
    names: dict[str, float] = {}

    def repl(match: re.Match[str]) -> str:
        name = f"v{len(names)}"
        names[name] = float(_evaluate(wb, match["sheet"] or sheet, f"{match['col']}{match['row']}"))
        return name

    tree = ast.parse(_REF.sub(repl, text), mode="eval")

    def ev(node: ast.AST) -> float:
        if isinstance(node, ast.Expression):
            return ev(node.body)
        if isinstance(node, ast.BinOp):
            return _OPS[type(node.op)](ev(node.left), ev(node.right))
        if isinstance(node, ast.Name):
            return names[node.id]
        if isinstance(node, ast.Constant):
            return float(node.value)
        raise ValueError(ast.dump(node))

    return ev(tree)


def test_workbook_formulas_match_python(published: dict[str, Any]) -> None:
    wb = load_workbook(WORKBOOK)
    annual = published["annual"]
    got = {k: _evaluate(wb, "Comparativa", c) for k, c in RESULT_CELLS.items()}
    for policy in ("fixed", "S1", "S2"):
        assert got[f"total_{policy}"] == pytest.approx(annual["by_policy"][policy]["total_cost_eur"], abs=0.5)
    for key in (
        "sensor_annual_cost_eur",
        "sensor_saving_eur",
        "sensor_balance_eur",
        "break_even_install_cost_eur",
    ):
        assert got[key] == pytest.approx(annual[key], abs=0.5)
    assert _evaluate(wb, "Comparativa", "B17") == ("Sí" if annual["sensors_pay_off"] else "No")


def test_workbook_recalculates_when_an_input_changes(published: dict[str, Any], params: Params) -> None:
    wb = load_workbook(WORKBOOK)
    wb["Entradas"]["B2"].value = 0.0  # sensor gratis: solo queda la cuota
    expected = published["annual"]["sensor_saving_eur"] - 90 * 12 * params.sensors.monthly_cost_eur
    assert _evaluate(wb, "Comparativa", "B15") == pytest.approx(expected, abs=0.5)
    assert np.isfinite(_evaluate(wb, "Comparativa", "B16"))
