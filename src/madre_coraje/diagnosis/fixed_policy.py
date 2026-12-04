from __future__ import annotations

import pandas as pd

NEAR_EMPTY = "casi vacío"
OVERFLOW = "desbordado"


def visits_in_year(history: pd.DataFrame, containers: pd.DataFrame, year: int) -> pd.DataFrame:
    in_year: pd.DataFrame = history[history["fecha"].dt.year == year]
    visits = in_year.merge(containers[["id", "barrio", "ubicacion", "capacidad_kg"]], on="id", how="left")
    visits["kg_estimado"] = impute_missing_weights(visits)
    return visits


def impute_missing_weights(visits: pd.DataFrame) -> pd.Series:
    """kg por visita; los pesos ausentes se rellenan con la media de su residuo y estado observado (S-08)."""
    state_mean = visits.groupby(["tipo", "estado_observado"])["kg_recogidos"].transform("mean")
    return visits["kg_recogidos"].fillna(state_mean)


def _summary(visits: pd.DataFrame, keys: list[str]) -> pd.DataFrame:
    flagged = visits.assign(
        near_empty=visits["estado_observado"].eq(NEAR_EMPTY),
        overflow=visits["estado_observado"].eq(OVERFLOW),
        missing_weight=visits["kg_recogidos"].isna(),
        fill_at_visit=visits["kg_estimado"] / visits["capacidad_kg"],
    )
    table = flagged.groupby(keys).agg(
        visits=("id", "size"),
        containers=("id", "nunique"),
        route_days=("fecha", "nunique"),
        missing_weight_visits=("missing_weight", "sum"),
        kg_recorded=("kg_recogidos", "sum"),
        kg_estimated=("kg_estimado", "sum"),
        near_empty_visits=("near_empty", "sum"),
        overflow_visits=("overflow", "sum"),
        mean_fill_at_visit=("fill_at_visit", "mean"),
    )
    table["near_empty_rate"] = table["near_empty_visits"] / table["visits"]
    table["overflow_rate"] = table["overflow_visits"] / table["visits"]
    return table


def diagnosis_by_waste(history: pd.DataFrame, containers: pd.DataFrame, year: int) -> pd.DataFrame:
    return _summary(visits_in_year(history, containers, year), ["tipo"])


def diagnosis_by_container(history: pd.DataFrame, containers: pd.DataFrame, year: int) -> pd.DataFrame:
    keys = ["tipo", "id", "barrio", "ubicacion"]
    return _summary(visits_in_year(history, containers, year), keys).drop(columns=["containers"])
