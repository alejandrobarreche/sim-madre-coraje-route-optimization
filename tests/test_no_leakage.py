"""Escenario 2: las lecturas de sensores no pueden usarse para estimar (ENUNCIADO §Condiciones).

import-linter bloquea los imports; este test bloquea además el acceso directo por ruta o tabla.
"""

from __future__ import annotations

import inspect
from pathlib import Path

import yaml

from madre_coraje import estimation, pipeline
from madre_coraje.params import ROOT

FORBIDDEN = ("lecturas_sensores", "sensores.lecturas", "SENSORS_CSV", "load_sensor_readings")


def test_estimation_never_mentions_sensor_sources() -> None:
    package = Path(estimation.__file__).parent
    offenders = [
        f"{path.name}: {token}"
        for path in package.rglob("*.py")
        for token in FORBIDDEN
        if token in path.read_text(encoding="utf-8")
    ]
    assert offenders == []


SENSOR_FILE = "lecturas_sensores"


def test_plan_s2_stage_never_reads_sensors() -> None:
    stages = yaml.safe_load((ROOT / "dvc.yaml").read_text(encoding="utf-8"))["stages"]
    for name in ("estimate_s2", "plan_s2", "validate_s2"):
        assert not any(SENSOR_FILE in str(dep) for dep in stages[name]["deps"]), name
    source = inspect.getsource(pipeline.stage_plan_s2) + inspect.getsource(pipeline.fill_model)
    assert not any(token in source for token in (*FORBIDDEN, "sensor_selection", "fit_sensor_model"))
