from __future__ import annotations

import csv
import zipfile
from pathlib import Path

import duckdb
import pandas as pd
import pytest

from madre_coraje.diagnosis.fixed_policy import diagnosis_by_container, diagnosis_by_waste, visits_in_year
from madre_coraje.exports.excel import write_workbook
from madre_coraje.io.db import build_database
from madre_coraje.io.history import load_history
from madre_coraje.io.paths import HISTORY_CSV
from madre_coraje.params import Params


@pytest.fixture(scope="module")
def history() -> pd.DataFrame:
    return load_history()


@pytest.fixture(scope="module")
def table(history: pd.DataFrame, containers: pd.DataFrame, params: Params) -> pd.DataFrame:
    return diagnosis_by_waste(history, containers, params.validation_split.diagnosis_year)


def test_counts_recomputed_by_hand(table: pd.DataFrame) -> None:
    """Cifras contadas con `grep` sobre el CSV crudo: líneas de 2025 por residuo y estado."""
    with HISTORY_CSV.open(encoding="utf-8") as fh:
        rows = [r for r in csv.DictReader(fh) if r["fecha"].startswith("2025-")]
    for waste, visits, overflows, missing in (("TEX", 1395, 274, 51), ("ACE", 383, 68, 15)):
        mine = [r for r in rows if r["tipo"] == waste]
        assert len(mine) == visits == table.at[waste, "visits"]
        assert sum(r["estado_observado"] == "desbordado" for r in mine) == overflows
        assert table.at[waste, "overflow_visits"] == overflows
        assert sum(r["kg_recogidos"] == "" for r in mine) == missing
        assert table.at[waste, "missing_weight_visits"] == missing


def test_imputation_only_fills_missing_weights(
    history: pd.DataFrame, containers: pd.DataFrame, params: Params
) -> None:
    visits = visits_in_year(history, containers, params.validation_split.diagnosis_year)
    observed = visits["kg_recogidos"].notna()
    assert (visits.loc[observed, "kg_estimado"] == visits.loc[observed, "kg_recogidos"]).all()
    assert visits["kg_estimado"].notna().all()


def test_rates_and_kg_are_consistent(table: pd.DataFrame) -> None:
    assert (table["kg_estimated"] > table["kg_recorded"]).all()
    assert table["near_empty_rate"].between(0, 1).all()
    assert table["overflow_rate"].between(0, 1).all()
    assert (table["overflow_rate"] == table["overflow_visits"] / table["visits"]).all()


def test_container_table_adds_up_to_waste_table(
    history: pd.DataFrame, containers: pd.DataFrame, params: Params, table: pd.DataFrame
) -> None:
    by_container = diagnosis_by_container(history, containers, params.validation_split.diagnosis_year)
    totals = by_container.groupby(level="tipo")[["visits", "overflow_visits", "kg_estimated"]].sum()
    pd.testing.assert_frame_equal(totals, table[["visits", "overflow_visits", "kg_estimated"]])


def test_sql_view_matches_python(tmp_path: Path, table: pd.DataFrame, params: Params) -> None:
    """La vista analisis.diagnostico_2025 (para cotejar en PyCharm) da las mismas cifras que el código."""
    assert params.validation_split.diagnosis_year == 2025, "actualiza el año en sql/020_diagnostico.sql"
    db = build_database(tmp_path / "test.duckdb")
    with duckdb.connect(str(db), read_only=True) as con:
        view = con.execute("SELECT * FROM analisis.diagnostico_2025").df().set_index("tipo")
    pairs = {
        "visitas": "visits",
        "dias_ruta": "route_days",
        "visitas_sin_peso": "missing_weight_visits",
        "kg_registrados": "kg_recorded",
        "kg_estimados": "kg_estimated",
        "pct_casi_vacios": "near_empty_rate",
        "pct_desbordes": "overflow_rate",
        "llenado_medio_visita": "mean_fill_at_visit",
    }
    for sql_col, py_col in pairs.items():
        for waste in ("TEX", "ACE"):
            assert view.at[waste, sql_col] == pytest.approx(table.at[waste, py_col]), sql_col


def test_workbook_bytes_are_stable(tmp_path: Path) -> None:
    frame = pd.DataFrame({"a": [1, 2], "b": ["x", "y"]})
    first = write_workbook(tmp_path / "a.xlsx", {"Hoja": frame}).read_bytes()
    second = write_workbook(tmp_path / "b.xlsx", {"Hoja": frame}).read_bytes()
    assert first == second
    with zipfile.ZipFile(tmp_path / "a.xlsx") as book:
        assert "xl/worksheets/sheet1.xml" in book.namelist()
    assert pd.read_excel(tmp_path / "a.xlsx").equals(frame)
