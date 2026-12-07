from __future__ import annotations

import json
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from madre_coraje.contracts import Scenario, Waste
from madre_coraje.io.paths import RESULTS
from madre_coraje.params import load_params, param_sources

app = FastAPI(title="Madre Coraje · rutas", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["GET"])


def _read(name: str) -> Any:
    path = RESULTS / name
    if not path.exists():
        raise HTTPException(404, f"{name} no generado: ejecuta `make all`")
    return json.loads(path.read_text(encoding="utf-8"))


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/network")
def network() -> Any:
    return _read("network.json")


@app.get("/api/metrics")
def metrics() -> Any:
    return _read("metrics.json")


@app.get("/api/params")
def params() -> dict[str, Any]:
    return {"values": load_params().model_dump(mode="json"), "sources": param_sources()}


@app.get("/api/plans/{scenario}/{waste}")
def plan(scenario: Scenario, waste: Waste) -> Any:
    return _read(f"plans/{scenario}_{waste}.json")


@app.get("/api/scenarios/{scenario}/{waste}")
def scenario(scenario: Scenario, waste: Waste) -> Any:
    return _read(f"scenarios/{scenario}_{waste}.json")
