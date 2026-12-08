from __future__ import annotations

from pathlib import Path

import pytest
from openpyxl import load_workbook

from madre_coraje.contracts import DailyPlan
from madre_coraje.exports.pdf import route_sheet_data, write_route_sheet_pdf
from madre_coraje.exports.route_sheet import COLUMNS, route_sheet
from madre_coraje.exports.xlsx import write_route_sheet_xlsx
from madre_coraje.io.paths import RESULTS

PLANS = sorted((RESULTS / "plans").glob("*.json"))


def _plan(path: Path) -> DailyPlan:
    return DailyPlan.model_validate_json(path.read_text())


@pytest.mark.parametrize("path", PLANS, ids=lambda p: p.stem)
def test_sheet_has_every_stop_in_route_order(path: Path) -> None:
    plan = _plan(path)
    sheet = route_sheet(plan)
    rows = [r for t in sheet.trips for r in t.rows]
    assert [r.container_id for r in rows] == [s.container_id for t in plan.trips for s in t.stops]
    for trip in sheet.trips:
        assert [r.order for r in trip.rows] == list(range(1, len(trip.rows) + 1))
        assert trip.rows == sorted(trip.rows, key=lambda r: r.arrival)


def test_centro_stops_are_marked_with_their_window() -> None:
    plan = _plan(RESULTS / "plans" / "S1_TEX.json")
    sheet = route_sheet(plan)
    centro = [r for t in sheet.trips for r in t.rows if r.barrio == "Centro"]
    assert centro and all(r.restricted for r in centro)
    assert any("11:00" in note for note in sheet.notes)


def test_xlsx_lists_the_stops_under_the_header(tmp_path: Path) -> None:
    plan = _plan(RESULTS / "plans" / "S2_TEX.json")
    ws = load_workbook(write_route_sheet_xlsx(plan, tmp_path / "hoja.xlsx")).active
    values = [[c.value for c in row] for row in ws.iter_rows()]
    header = values.index(list(COLUMNS))
    ids = [row[2] for row in values[header + 1 :] if isinstance(row[1], int)]
    assert ids == [s.container_id for t in plan.trips for s in t.stops]
    assert ws.page_setup.orientation == "portrait"


def test_pdf_is_reproducible(tmp_path: Path) -> None:
    plan = _plan(RESULTS / "plans" / "S1_ACE.json")
    first = write_route_sheet_pdf(plan, tmp_path / "a.pdf").read_bytes()
    second = write_route_sheet_pdf(plan, tmp_path / "b.pdf").read_bytes()
    assert first.startswith(b"%PDF") and first == second


def test_pdf_data_carries_the_driver_columns() -> None:
    data = route_sheet_data(_plan(RESULTS / "plans" / "S1_TEX.json"))
    assert data["columns"] == list(COLUMNS)
    assert {"Contenedor", "Barrio", "Llegada", "kg esperados"} <= set(COLUMNS)
