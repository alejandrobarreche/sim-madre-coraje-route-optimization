"""Reconstrucción de las rutas fijas de 2025 para estimar km, horas y coste por kg (S-13)."""

from __future__ import annotations

from typing import Any

import pandas as pd

from madre_coraje.contracts import DailyPlan, Waste
from madre_coraje.diagnosis.fixed_policy import OVERFLOW, visits_in_year
from madre_coraje.params import Params, min_to_hhmm
from madre_coraje.routing.model import container_index
from madre_coraje.routing.problem import Node, RoutingProblem, build_daily_plan
from madre_coraje.routing.solvers.ortools_vrp import solve_ortools
from madre_coraje.routing.validate import validate_plan


def reconstruct_day(
    day_visits: pd.DataFrame, waste: Waste, containers: pd.DataFrame, distances: pd.DataFrame, params: Params
) -> DailyPlan:
    restricted = dict(zip(containers["id"], containers["zona_restringida"], strict=True))
    nodes = [
        Node(
            id=str(r["id"]),
            barrio=str(r["barrio"]),
            restricted=bool(restricted[r["id"]]),
            load_kg=float(r["kg_estimado"]),
        )
        for r in day_visits.to_dict("records")
    ]
    problem = RoutingProblem(waste, nodes, distances, params)
    date = pd.Timestamp(day_visits["fecha"].iloc[0]).date()
    plan = build_daily_plan(problem, solve_ortools(problem), "S1", date, params_hash="fixed-2025")
    report = validate_plan(plan, distances, container_index(containers), params)
    if not report.ok or plan.postponed:
        raise RuntimeError(
            f"Ruta fija del {date} ({waste}) no factible: {report.violations} {plan.postponed}"
        )
    return plan


def fixed_route_days(
    history: pd.DataFrame, containers: pd.DataFrame, distances: pd.DataFrame, params: Params
) -> pd.DataFrame:
    visits = visits_in_year(history, containers, params.validation_split.diagnosis_year)
    rows: list[dict[str, Any]] = []
    for (waste, date), day in visits.groupby(["tipo", "fecha"]):
        plan = reconstruct_day(day, waste, containers, distances, params)  # type: ignore[arg-type]
        rows.append(
            {
                "tipo": waste,
                "fecha": pd.Timestamp(str(date)).date(),
                "containers": plan.kpis.n_containers,
                "trips": len(plan.trips),
                "kg": plan.kpis.kg,
                "km": plan.kpis.km,
                "end": min_to_hhmm(plan.kpis.end_min or params.operations.shift_start_min),
                "hours": ((plan.kpis.end_min or 0) - params.operations.shift_start_min) / 60,
                "route_cost_eur": plan.kpis.route_cost_eur,
                "driver_cost_eur": plan.kpis.driver_cost_eur,
                "cost_eur": plan.kpis.cost_eur,
                "overflows": int((day["estado_observado"] == OVERFLOW).sum()),
                "sequence": " | ".join(" → ".join(s.container_id for s in t.stops) for t in plan.trips),
            }
        )
    return pd.DataFrame(rows)


def fixed_route_summary(days: pd.DataFrame, params: Params) -> dict[str, dict[str, float | int]]:
    summary: dict[str, dict[str, float | int]] = {}
    for waste, group in days.groupby("tipo"):
        overflow_cost = float(group["overflows"].sum()) * params.waste[str(waste)].overflow_cost_eur  # type: ignore[index]
        cost, kg = float(group["cost_eur"].sum()), float(group["kg"].sum())
        summary[str(waste)] = {
            "route_days": len(group),
            "km": round(float(group["km"].sum()), 1),
            "km_per_day": round(float(group["km"].mean()), 2),
            "hours": round(float(group["hours"].sum()), 1),
            "days_with_two_or_more_trips": int((group["trips"] >= 2).sum()),  # noqa: PLR2004
            "route_cost_eur": round(float(group["route_cost_eur"].sum()), 2),
            "driver_cost_eur": round(float(group["driver_cost_eur"].sum()), 2),
            "cost_eur": round(cost, 2),
            "kg": round(kg, 1),
            "cost_per_kg_eur": round(cost / kg, 4),
            "overflow_cost_eur": round(overflow_cost, 2),
            "cost_per_kg_with_overflows_eur": round((cost + overflow_cost) / kg, 4),
        }
    return summary
