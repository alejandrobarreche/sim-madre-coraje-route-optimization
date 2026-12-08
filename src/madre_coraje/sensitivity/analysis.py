"""Sensibilidad de la sensorización parcial (#20): qué parámetro cambia la decisión y en qué valor (S-27)."""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd

from madre_coraje.economics.comparison import sensor_annual_cost
from madre_coraje.economics.partial_sensors import coverage_curve
from madre_coraje.params import Params

Evaluator = Callable[[Params], pd.DataFrame]


@dataclass(frozen=True)
class Decision:
    n_sensors: int
    ids: tuple[str, ...]
    net_saving_eur: float
    all_sensors_net_eur: float

    @property
    def any_sensor(self) -> bool:
        return self.n_sensors > 0

    @property
    def all_sensors(self) -> bool:
        return self.all_sensors_net_eur > 0


def get_value(params: Params, path: str) -> float:
    node: Any = params.model_dump()
    for key in path.split("."):
        node = node[key]
    return float(node)


def override(params: Params, path: str, value: float) -> Params:
    data = params.model_dump()
    *parents, leaf = path.split(".")
    node = data
    for key in parents:
        node = node[key]
    if leaf not in node:
        raise KeyError(f"Parámetro desconocido: {path}")
    node[leaf] = value
    return Params.model_validate(data)


def decide(values: pd.DataFrame, params: Params) -> Decision:
    """Número óptimo de sensores: el que maximiza el saldo acumulado del ranking (S-26)."""
    ranked = values.sort_values(["value_eur", "id"], ascending=[False, True], kind="stable")
    curve = coverage_curve(ranked, sensor_annual_cost(params, 1))["net_eur"].to_numpy()
    best = int(np.argmax(curve))
    return Decision(
        n_sensors=best,
        ids=tuple(ranked["id"].head(best)),
        net_saving_eur=float(curve[best]),
        all_sensors_net_eur=float(curve[-1]),
    )


def bisect(changed: Callable[[float], bool], inside: float, outside: float, tol: float) -> float:
    """Valor en el que cambia la decisión entre `inside` (igual que la base) y `outside` (distinta).

    Devuelve el extremo del lado cambiado del último intervalo, de ancho ≤ tol: a partir de ahí cambia."""
    while abs(outside - inside) > tol:
        mid = (inside + outside) / 2
        if changed(mid):
            outside = mid
        else:
            inside = mid
    return outside


DECISIONS: dict[str, Callable[[Decision, Decision], bool]] = {
    # alguno sí / ninguno: la recomendación al patronato
    "any_sensor": lambda d, base: d.any_sensor != base.any_sensor,
    # cuántos: el tamaño del piloto
    "n_sensors": lambda d, base: d.n_sensors != base.n_sensors,
    # los 90: la pregunta 4 del enunciado
    "all_sensors": lambda d, base: d.all_sensors != base.all_sensors,
}


def analyse(
    evaluate: Evaluator,
    params: Params,
    paths: Sequence[str],
    *,
    relative_range: float,
    grid_points: int,
    tolerance: float,
) -> dict[str, Any]:
    """Barrido de cada parámetro en ±relative_range, tornado del saldo y umbrales por bisección.

    El primer cambio de cada decisión a cada lado de la base se localiza en la rejilla y se afina por
    bisección hasta tolerance × valor base."""
    base = decide(evaluate(params), params)
    sweeps: list[dict[str, Any]] = []
    tornado: list[dict[str, Any]] = []
    thresholds: list[dict[str, Any]] = []
    for path in paths:
        v0 = get_value(params, path)

        def at(v: float, path: str = path) -> Decision:
            p = override(params, path, v)
            return decide(evaluate(p), p)

        grid = np.linspace(v0 * (1 - relative_range), v0 * (1 + relative_range), grid_points)
        grid = np.unique(np.append(grid, v0))
        results = [at(float(v)) for v in grid]
        sweeps.extend(
            {
                "parameter": path,
                "value": float(v),
                "n_sensors": d.n_sensors,
                "net_saving_eur": d.net_saving_eur,
                "all_sensors_net_eur": d.all_sensors_net_eur,
            }
            for v, d in zip(grid, results, strict=True)
        )
        low, high = results[0], results[-1]
        tornado.append(
            {
                "parameter": path,
                "base": v0,
                "low": float(grid[0]),
                "high": float(grid[-1]),
                "net_low_eur": low.net_saving_eur,
                "net_high_eur": high.net_saving_eur,
                "n_low": low.n_sensors,
                "n_high": high.n_sensors,
                "span_eur": abs(high.net_saving_eur - low.net_saving_eur),
            }
        )
        i0 = int(np.searchsorted(grid, v0))
        for name, differs in DECISIONS.items():
            for side, order in (("down", range(i0 - 1, -1, -1)), ("up", range(i0 + 1, len(grid)))):
                prev = i0
                for i in order:
                    if differs(results[i], base):
                        value = bisect(
                            lambda v, rule=differs: rule(at(v), base),  # type: ignore[misc]
                            float(grid[prev]),
                            float(grid[i]),
                            tolerance * abs(v0),
                        )
                        after = at(value)
                        thresholds.append(
                            {
                                "parameter": path,
                                "decision": name,
                                "direction": side,
                                "base": v0,
                                "value": value,
                                "change_pct": (value / v0 - 1) * 100,
                                "precision": tolerance * abs(v0),
                                "n_sensors_after": after.n_sensors,
                                "ids_after": list(after.ids),
                            }
                        )
                        break
                    prev = i
    tornado.sort(key=lambda r: r["span_eur"], reverse=True)
    thresholds.sort(key=lambda r: abs(r["change_pct"]))
    return {
        "base": {
            "n_sensors": base.n_sensors,
            "ids": list(base.ids),
            "net_saving_eur": base.net_saving_eur,
            "all_sensors_net_eur": base.all_sensors_net_eur,
        },
        "tornado": tornado,
        "thresholds": thresholds,
        "sweeps": sweeps,
    }
