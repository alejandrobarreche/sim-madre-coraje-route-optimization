from __future__ import annotations

import datetime as dt
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Waste = Literal["TEX", "ACE"]
Scenario = Literal["S1", "S2"]
FillSource = Literal["measured", "estimated", "unknown"]


class Contract(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid", json_schema_serialization_defaults_required=True)


class Depot(Contract):
    id: str
    name: str
    lat: float
    lon: float


class ContainerState(Contract):
    id: str
    waste: Waste
    barrio: str
    location_type: str
    lat: float
    lon: float
    capacity_kg: float
    restricted: bool
    current_sector: str
    fill_pct: float | None = Field(None, description="Nivel medido (S1) o estimado (S2) a las 06:00")
    fill_pct_low: float | None = None
    fill_pct_high: float | None = None
    fill_source: FillSource = "unknown"
    overflow_prob: float | None = Field(None, ge=0, le=1)
    selected: bool = False
    postponed: bool = False


class Stop(Contract):
    order: int = Field(ge=1)
    container_id: str
    barrio: str
    arrival_min: float = Field(description="Minutos desde las 00:00")
    expected_kg: float = Field(ge=0)


class Trip(Contract):
    index: int = Field(ge=1)
    stops: list[Stop]
    km: float = Field(ge=0)
    load_kg: float = Field(ge=0)
    start_min: float
    end_min: float = Field(description="Fin de la descarga en la base")


class Kpis(Contract):
    n_containers: int
    kg: float
    km: float
    end_min: float | None
    cost_eur: float
    route_cost_eur: float
    driver_cost_eur: float
    expected_overflows: float


class PlanContext(Contract):
    """Lo que el front necesita para dibujar la jornada y la hoja de ruta sin leer params.yaml."""

    vehicle: str
    vehicle_capacity_kg: float
    service_min: float
    unload_min: float
    shift_start_min: float
    shift_end_min: float
    restricted_end_min: float = Field(description="Hora límite para empezar a vaciar en Centro (S-07)")
    reading_time: str
    next_opportunity: dt.date


class DailyPlan(Contract):
    scenario: Scenario
    waste: Waste
    date: dt.date
    trips: list[Trip]
    postponed: list[str] = Field(description="Seleccionados que no caben: los menos urgentes")
    kpis: Kpis
    solver: str
    params_hash: str
    context: PlanContext | None = None


class ScenarioResult(Contract):
    plan: DailyPlan | None
    containers: list[ContainerState]


class Network(Contract):
    depot: Depot
    containers: list[ContainerState]


CONTRACTS: dict[str, type[Contract]] = {
    "Network": Network,
    "ScenarioResult": ScenarioResult,
    "DailyPlan": DailyPlan,
}
