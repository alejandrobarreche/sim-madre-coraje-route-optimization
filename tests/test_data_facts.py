"""Cada test reproduce una afirmación del enunciado sobre los datos (ENUNCIADO.md / README.md)."""

from __future__ import annotations

import numpy as np
import pandas as pd

from madre_coraje.io.history import load_history
from madre_coraje.io.network import load_depot
from madre_coraje.io.paths import verify_raw
from madre_coraje.io.sensors import load_sensor_readings


def test_raw_data_untouched() -> None:
    assert verify_raw() == []


def test_container_counts(containers: pd.DataFrame) -> None:
    assert containers["tipo"].value_counts().to_dict() == {"TEX": 60, "ACE": 30}


def test_capacities_match_statement(containers: pd.DataFrame, params) -> None:
    for waste, group in containers.groupby("tipo"):
        assert set(group["capacidad_kg"]) == {params.waste[waste].container_capacity_kg}


def test_restricted_are_the_11_in_centro(containers: pd.DataFrame) -> None:
    restricted = containers[containers["zona_restringida"]]
    assert len(restricted) == 11
    assert set(restricted["barrio"]) == {"Centro"}


def test_three_textile_containers_installed_in_2026(containers: pd.DataFrame) -> None:
    recent = containers[containers["fecha_alta"] >= "2026-01-01"]
    assert len(recent) == 3
    assert set(recent["tipo"]) == {"TEX"}


def test_history_shape_and_period() -> None:
    history = load_history()
    assert len(history) == 3689
    assert history["fecha"].min() == pd.Timestamp("2024-11-04")
    assert history["fecha"].max() == pd.Timestamp("2026-11-20")


def test_about_4_percent_missing_weights() -> None:
    rate = load_history()["kg_recogidos"].isna().mean()
    assert 0.03 < rate < 0.05


def test_overflow_records_are_censored_at_capacity(containers: pd.DataFrame) -> None:
    history = load_history().merge(containers[["id", "capacidad_kg"]], on="id")
    overflow = history[(history["estado_observado"] == "desbordado") & history["kg_recogidos"].notna()]
    ratio = overflow["kg_recogidos"] / overflow["capacidad_kg"]
    assert abs(ratio.mean() - 1) < 0.01
    assert ratio.between(0.93, 1.07).all()


def test_sensor_period_and_missing_rate() -> None:
    readings = load_sensor_readings()
    assert readings["fecha_hora"].min() == pd.Timestamp("2026-09-28 06:00")
    assert readings["fecha_hora"].max() == pd.Timestamp("2026-11-23 06:00")
    assert readings["id"].nunique() == 90
    assert readings["nivel_pct"].isna().mean() < 0.03


def test_distance_matrix_symmetric_and_complete(distances: pd.DataFrame, containers: pd.DataFrame) -> None:
    assert set(distances.index) == set(containers["id"]) | {"BASE"}
    assert np.allclose(distances.to_numpy(), distances.to_numpy().T)
    assert (np.diag(distances.to_numpy()) == 0).all()


def test_distance_matrix_is_straight_line_times_1_35(
    distances: pd.DataFrame, containers: pd.DataFrame
) -> None:
    depot = load_depot()
    coords = containers.set_index("id")[["lat", "lon"]]
    coords.loc[depot.id] = [depot.lat, depot.lon]
    coords = coords.loc[distances.index]
    lat, lon = np.radians(coords["lat"].to_numpy()), np.radians(coords["lon"].to_numpy())
    a = (
        np.sin((lat[:, None] - lat) / 2) ** 2
        + np.cos(lat[:, None]) * np.cos(lat) * np.sin((lon[:, None] - lon) / 2) ** 2
    )
    straight = 2 * 6371 * np.arcsin(np.sqrt(a))
    # por debajo de 1 km el redondeo de la matriz a metros mueve el ratio hasta ±3 %
    far = straight >= 1
    assert np.allclose(distances.to_numpy()[far] / straight[far], 1.35, atol=0.005)
