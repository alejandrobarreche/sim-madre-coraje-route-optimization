from __future__ import annotations

import hashlib
from pathlib import Path

from madre_coraje.params import ROOT

RAW = ROOT / "data" / "raw"
PROCESSED = ROOT / "data" / "processed"
RESULTS = ROOT / "results"
CHECKSUMS = ROOT / "data" / "checksums.sha256"
DB_PATH = PROCESSED / "madre_coraje.duckdb"

CONTAINERS_CSV = RAW / "contenedores.csv"
HISTORY_CSV = RAW / "historico_recogidas.csv"
SENSORS_CSV = RAW / "lecturas_sensores.csv"
DISTANCES_CSV = RAW / "matriz_distancias.csv"


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def expected_checksums() -> dict[str, str]:
    pairs = (line.split() for line in CHECKSUMS.read_text().splitlines() if line.strip())
    return {name: digest for digest, name in pairs}


def verify_raw() -> list[str]:
    return [name for name, digest in expected_checksums().items() if sha256(RAW / name) != digest]
