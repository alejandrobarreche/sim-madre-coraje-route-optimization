from __future__ import annotations

import datetime as dt
from functools import cache
from pathlib import Path
from typing import Any

import yaml
from pydantic import BaseModel, ConfigDict, field_validator

from madre_coraje.contracts import Waste

ROOT = Path(__file__).resolve().parents[2]
PARAMS_PATH = ROOT / "params.yaml"

WASTES: tuple[Waste, ...] = ("TEX", "ACE")


class _Frozen(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")


def _hhmm(value: object) -> object:
    # `dvc exp run -S` reescribe params.yaml sin comillas y YAML 1.1 lee 15:00 como sexagesimal (900),
    # que son justo los minutos desde las 00:00
    return min_to_hhmm(value) if isinstance(value, int) else value


class WasteParams(_Frozen):
    vehicle_name: str = ""
    container_capacity_kg: float
    vehicle_capacity_kg: float
    cost_per_km_eur: float
    service_time_min: float
    unload_time_min: float
    overflow_cost_eur: float
    fixed_policy_period_days: int


class Planning(_Frozen):
    date: dt.date
    sensor_reading_time: str
    next_opportunity: dict[Waste, dt.date]
    dynamic_weekdays: dict[Waste, list[int]]

    _time = field_validator("sensor_reading_time", mode="before")(_hhmm)


class ValidationSplit(_Frozen):
    train_until: dt.date
    diagnosis_year: int


class Operations(_Frozen):
    speed_kmh: float
    driver_cost_eur_per_hour: float
    shift_start: str
    shift_end: str
    restricted_window_start: str
    restricted_window_end: str
    vehicles_per_waste: int
    depot_id: str

    _times = field_validator(
        "shift_start", "shift_end", "restricted_window_start", "restricted_window_end", mode="before"
    )(_hhmm)

    @property
    def shift_start_min(self) -> int:
        return hhmm_to_min(self.shift_start)

    @property
    def shift_end_min(self) -> int:
        return hhmm_to_min(self.shift_end)

    @property
    def restricted_start_min(self) -> int:
        return hhmm_to_min(self.restricted_window_start)

    @property
    def restricted_end_min(self) -> int:
        return hhmm_to_min(self.restricted_window_end)


class Sensors(_Frozen):
    install_cost_eur: float
    monthly_cost_eur: float
    lifetime_years: float
    accuracy_pct_points: float
    missing_reading_rate: float


class SensorModel(_Frozen):
    noise_coverage_sigmas: float
    drop_threshold_sigmas: float
    rate_half_life_days: float


class Estimation(_Frozen):
    interval_level: float
    location_prior_sd_log: float


class Policy(_Frozen):
    max_overflow_risk_s1: float
    min_candidate_risk: float
    max_overflow_risk_s2: dict[Waste, float]


class ThresholdAnalysis(_Frozen):
    validation_grid_step: float
    day_grid: tuple[float, ...]


class Economics(_Frozen):
    backtest_from: dt.date
    backtest_to: dt.date
    weeks_per_year: int
    sensor_noise_seed: int
    solution_limit: int
    time_limit_s: int


class Sensitivity(_Frozen):
    relative_range: float
    grid_points: int
    bisection_tolerance: float
    parameters: tuple[str, ...]


class Solver(_Frozen):
    solution_limit: int
    time_limit_s: int
    milp_time_limit_s: float = 60
    benchmark_sizes: tuple[int, ...] = (6, 9, 12, 15)


class Scale(_Frozen):
    depots: int
    cities: int
    containers: dict[Waste, int]
    detour_factor: float
    city_spacing_km: float
    depot_spacing_km: float
    jitter_km: float
    seed: int
    curve_sizes: tuple[int, ...]


class Params(_Frozen):
    planning: Planning
    validation_split: ValidationSplit
    waste: dict[Waste, WasteParams]
    operations: Operations
    sensors: Sensors
    sensor_model: SensorModel
    estimation: Estimation
    policy: Policy
    threshold_analysis: ThresholdAnalysis
    economics: Economics
    sensitivity: Sensitivity
    solver: Solver
    scale: Scale


def hhmm_to_min(hhmm: str) -> int:
    hours, minutes = hhmm.split(":")
    return int(hours) * 60 + int(minutes)


def min_to_hhmm(minutes: float) -> str:
    total = round(minutes)
    return f"{total // 60:02d}:{total % 60:02d}"


def _is_leaf(node: Any) -> bool:
    return isinstance(node, dict) and "value" in node and "source" in node


def _values(node: Any) -> Any:
    if _is_leaf(node):
        return node["value"]
    if isinstance(node, dict):
        return {key: _values(child) for key, child in node.items()}
    return node


def _sources(node: Any, prefix: str = "") -> dict[str, str]:
    if _is_leaf(node):
        return {prefix: node["source"]}
    if isinstance(node, dict):
        out: dict[str, str] = {}
        for key, child in node.items():
            out |= _sources(child, f"{prefix}.{key}" if prefix else str(key))
        return out
    raise ValueError(f"Parámetro sin `source`: {prefix}")


def load_raw(path: Path = PARAMS_PATH) -> dict[str, Any]:
    with path.open(encoding="utf-8") as fh:
        data: dict[str, Any] = yaml.safe_load(fh)
    return data


@cache
def load_params(path: Path = PARAMS_PATH) -> Params:
    return Params.model_validate(_values(load_raw(path)))


def param_sources(path: Path = PARAMS_PATH) -> dict[str, str]:
    return _sources(load_raw(path))
