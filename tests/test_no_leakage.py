"""Escenario 2: las lecturas de sensores no pueden usarse para estimar (ENUNCIADO §Condiciones).

import-linter bloquea los imports; este test bloquea además el acceso directo por ruta o tabla.
"""

from __future__ import annotations

from pathlib import Path

from madre_coraje import estimation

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
