from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

import pandas as pd
import yaml

from madre_coraje.contracts import CONTRACTS, ContainerState, Network
from madre_coraje.io.history import load_history
from madre_coraje.io.network import load_containers, load_depot
from madre_coraje.io.paths import RESULTS
from madre_coraje.params import PARAMS_PATH, ROOT

ASSUMPTIONS_PATH = ROOT / "config" / "assumptions.yaml"
SCHEMA_PATH = ROOT / "web" / "src" / "contracts" / "schema.json"
README_PATH = ROOT / "README.md"
ASSUMPTIONS_START = "<!-- assumptions:start (generado por `uv run mc docs-sync`, no editar) -->"
ASSUMPTIONS_END = "<!-- assumptions:end -->"


def params_hash() -> str:
    return hashlib.sha256(PARAMS_PATH.read_bytes()).hexdigest()[:12]


def write_json(path: Path, payload: Any) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2, default=str) + "\n", encoding="utf-8")
    return path


def container_states(df: pd.DataFrame) -> list[ContainerState]:
    return [
        ContainerState(
            id=row["id"],
            waste=row["tipo"],
            barrio=row["barrio"],
            location_type=row["ubicacion"],
            lat=row["lat"],
            lon=row["lon"],
            capacity_kg=row["capacidad_kg"],
            restricted=row["zona_restringida"],
            current_sector=row["sector_actual"],
        )
        for row in df.to_dict("records")
    ]


def stage_network() -> Path:
    network = Network(depot=load_depot(), containers=container_states(load_containers()))
    return write_json(RESULTS / "network.json", network.model_dump(mode="json"))


def stage_contracts() -> Path:
    schema: dict[str, Any] = {
        "$schema": "https://json-schema.org/draft/2020-12/schema",
        "title": "MadreCorajeContracts",
        "$defs": {},
        "properties": {},
    }
    for name, model in CONTRACTS.items():
        model_schema = model.model_json_schema(ref_template="#/$defs/{model}", mode="serialization")
        schema["$defs"] |= model_schema.pop("$defs", {})
        schema["$defs"][name] = model_schema
        schema["properties"][name] = {"$ref": f"#/$defs/{name}"}
    return write_json(SCHEMA_PATH, schema)


def data_facts() -> dict[str, Any]:
    containers = load_containers()
    history = load_history()
    return {
        "containers": {
            "total": len(containers),
            "by_waste": containers["tipo"].value_counts().sort_index().to_dict(),
            "restricted": int(containers["zona_restringida"].sum()),
            "barrios": int(containers["barrio"].nunique()),
        },
        "history": {
            "visits": len(history),
            "first_date": history["fecha"].min().date().isoformat(),
            "last_date": history["fecha"].max().date().isoformat(),
            "missing_weight_rate": round(float(history["kg_recogidos"].isna().mean()), 4),
            "overflow_rate": round(float((history["estado_observado"] == "desbordado").mean()), 4),
        },
    }


def stage_metrics() -> Path:
    payload = {"params_hash": params_hash(), "data": data_facts()}
    return write_json(RESULTS / "metrics.json", payload)


def load_assumptions() -> list[dict[str, str]]:
    with ASSUMPTIONS_PATH.open(encoding="utf-8") as fh:
        data: list[dict[str, str]] = yaml.safe_load(fh)
    return data


def assumptions_markdown() -> str:
    rows = ["| ID | Supuesto | Estado |", "|---|---|---|"]
    rows += [
        f"| {a['id']} | **{a['titulo']}.** {a['supuesto']} | {a['estado']} |" for a in load_assumptions()
    ]
    return "\n".join(rows)


def sync_readme(*, write: bool = True) -> bool:
    text = README_PATH.read_text(encoding="utf-8")
    if ASSUMPTIONS_START not in text:
        return False
    head, rest = text.split(ASSUMPTIONS_START, 1)
    _, tail = rest.split(ASSUMPTIONS_END, 1)
    new = f"{head}{ASSUMPTIONS_START}\n{assumptions_markdown()}\n{ASSUMPTIONS_END}{tail}"
    if write and new != text:
        README_PATH.write_text(new, encoding="utf-8")
    return new != text
