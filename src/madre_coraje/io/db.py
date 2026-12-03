from __future__ import annotations

from pathlib import Path

import duckdb
import pandas as pd

from madre_coraje.io.history import load_history
from madre_coraje.io.network import load_containers, load_distances
from madre_coraje.io.paths import DB_PATH
from madre_coraje.io.sensors import load_sensor_readings
from madre_coraje.params import ROOT

SQL_DIR = ROOT / "sql"
STORAGE_VERSION = "v1.0.0"  # legible por el driver JDBC de DuckDB de PyCharm


def _distances_long(matrix: pd.DataFrame) -> pd.DataFrame:
    return (
        matrix.rename_axis("origen").reset_index().melt(id_vars="origen", var_name="destino", value_name="km")
    )


def build_database(path: Path = DB_PATH) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.unlink(missing_ok=True)
    tables = {
        "raw.contenedores": load_containers(),
        "raw.historico_recogidas": load_history(),
        "raw.distancias": _distances_long(load_distances()),
        "sensores.lecturas": load_sensor_readings(),
    }
    with duckdb.connect(str(path), config={"storage_compatibility_version": STORAGE_VERSION}) as con:
        con.execute("CREATE SCHEMA raw; CREATE SCHEMA sensores; CREATE SCHEMA analisis;")
        for name, frame in tables.items():
            con.register("frame", frame)
            con.execute(f"CREATE TABLE {name} AS SELECT * FROM frame")
            con.unregister("frame")
        for sql_file in sorted(SQL_DIR.glob("*.sql")):
            con.execute(sql_file.read_text(encoding="utf-8"))
    return path
