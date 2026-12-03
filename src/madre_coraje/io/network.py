from __future__ import annotations

import pandas as pd

from madre_coraje.contracts import Depot
from madre_coraje.io.paths import CONTAINERS_CSV, DISTANCES_CSV
from madre_coraje.io.schemas import ContainersSchema
from madre_coraje.params import load_params


def _raw_containers() -> pd.DataFrame:
    return pd.read_csv(CONTAINERS_CSV, dtype={"sector_actual": "string"})


def load_depot() -> Depot:
    depot_id = load_params().operations.depot_id
    df = _raw_containers()
    row = df[df["id"] == depot_id].to_dict("records")[0]
    return Depot(id=depot_id, name=row["ubicacion"], lat=row["lat"], lon=row["lon"])


def load_containers() -> pd.DataFrame:
    df = _raw_containers()
    df = df[df["tipo"] != "BASE"].copy()
    df["zona_restringida"] = df["zona_restringida"].map({"si": True, "no": False})
    df["fecha_alta"] = pd.to_datetime(df["fecha_alta"])
    df["sector_actual"] = df["sector_actual"].astype(str)
    return ContainersSchema.validate(df.reset_index(drop=True))


def load_distances() -> pd.DataFrame:
    matrix = pd.read_csv(DISTANCES_CSV, index_col=0)
    if list(matrix.index) != list(matrix.columns):
        raise ValueError("La matriz de distancias no tiene el mismo orden en filas y columnas")
    return matrix
