from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

import pandas as pd
import yaml

from madre_coraje.contracts import CONTRACTS, ContainerState, DailyPlan, Network, ScenarioResult, Waste
from madre_coraje.diagnosis.fixed_policy import diagnosis_by_container, diagnosis_by_waste
from madre_coraje.diagnosis.heterogeneity import fill_rates, heterogeneity_summary
from madre_coraje.economics.backtest import (
    BacktestInputs,
    backtest_params,
    fixed_planner,
    reconstruct_deposits,
    run_backtest,
    s1_planner,
    s2_planner,
)
from madre_coraje.economics.comparison import annual_comparison, seasonal_factor, window_totals
from madre_coraje.economics.fixed_routes import fixed_route_days, fixed_route_summary
from madre_coraje.economics.partial_sensors import coverage_curve, partial_summary, sensor_values
from madre_coraje.economics.risk_threshold import (
    break_even_risk,
    choose_threshold,
    day_curve,
    validation_cost_curve,
    validation_grid,
    visit_cost,
)
from madre_coraje.estimation.eda import eda_summary, interval_rates
from madre_coraje.estimation.fill_model import FillModel, fit_fill_model
from madre_coraje.estimation.plan_rule import model_selection
from madre_coraje.estimation.validation import predict_visits, validation_summary
from madre_coraje.evaluation import readings_at, sensor_check, sensor_check_summary
from madre_coraje.exports.comparison_workbook import write_comparison_workbook
from madre_coraje.exports.excel import write_workbook
from madre_coraje.exports.pdf import write_route_sheet_pdf
from madre_coraje.exports.route_sheet import sheet_name
from madre_coraje.exports.xlsx import write_route_sheet_xlsx
from madre_coraje.io.history import load_history
from madre_coraje.io.network import load_containers, load_depot, load_distances
from madre_coraje.io.paths import RESULTS
from madre_coraje.io.sensors import load_sensor_readings
from madre_coraje.params import PARAMS_PATH, ROOT, WASTES, hhmm_to_min, load_params
from madre_coraje.planning import DayResult, day_summary, nodes_from_selection, plan_day
from madre_coraje.routing.benchmark import run_benchmark, synthetic_problem, with_tight_trips
from madre_coraje.routing.problem import RoutingProblem
from madre_coraje.routing.scale import jerez_template, run_scale_benchmark
from madre_coraje.selection.rule import at_minute, risk_horizon, sensor_selection
from madre_coraje.selection.sensors import fit_sensor_model
from madre_coraje.sensitivity.analysis import analyse

ASSUMPTIONS_PATH = ROOT / "config" / "assumptions.yaml"
SCHEMA_PATH = ROOT / "web" / "src" / "contracts" / "schema.json"
ASSUMPTIONS_DOC = ROOT / "config" / "SUPUESTOS.md"
ASSUMPTIONS_START = "<!-- assumptions:start (generado por `uv run mc docs-sync`, no editar) -->"
ASSUMPTIONS_END = "<!-- assumptions:end -->"
# Salidas de etapas que `stage_metrics` reúne en results/metrics.json (declararlas también en dvc.yaml).
STAGE_RESULTS = {
    "diagnosis": RESULTS / "diagnosis.json",
    "fixed_routes": RESULTS / "fixed_routes.json",
    "plan_s1": RESULTS / "plan_s1.json",
    "eda": RESULTS / "eda.json",
    "estimation_s2": RESULTS / "estimation_s2.json",
    "validation_s2": RESULTS / "validation_s2.json",
    "plan_s2": RESULTS / "plan_s2.json",
    "evaluation_s2": RESULTS / "evaluation_s2.json",
    "risk_threshold": RESULTS / "risk_threshold.json",
    "economics": RESULTS / "economics.json",
    "partial_sensors": RESULTS / "partial_sensors.json",
    "sensitivity": RESULTS / "sensitivity.json",
    # fuera de dvc.yaml: los tiempos dependen de la máquina; se regenera a mano con `mc benchmark` (S-14)
    "solver_benchmark": RESULTS / "solver_benchmark.json",
    # ídem: red sintética del tamaño real, se regenera a mano con `mc scale-benchmark` (S-28)
    "scale_benchmark": RESULTS / "scale_benchmark.json",
}
# curvas fuera de metrics.json para no inflar el diff de métricas del PR
RISK_CURVES_PATH = RESULTS / "risk_threshold" / "curves.json"
ROUTE_SHEETS = RESULTS / "exports" / "hojas_ruta"
SCENARIOS = ("S1", "S2")
PARTIAL_RANKING_PATH = RESULTS / "partial_sensors" / "ranking.json"
PARTIAL_TOP = 10
SENSITIVITY_SWEEPS_PATH = RESULTS / "sensitivity" / "sweeps.json"
DIAGNOSIS_LABELS = {
    "tipo": "Residuo",
    "id": "Contenedor",
    "barrio": "Barrio",
    "ubicacion": "Ubicación",
    "visits": "Visitas",
    "containers": "Contenedores",
    "route_days": "Días de ruta",
    "missing_weight_visits": "Visitas sin peso",
    "kg_recorded": "kg registrados",
    "kg_estimated": "kg con imputación (S-08)",
    "near_empty_visits": "Visitas casi vacío",
    "overflow_visits": "Desbordes",
    "mean_fill_at_visit": "Llenado medio en la visita",
    "near_empty_rate": "% casi vacío",
    "overflow_rate": "% desbordes",
    "kg": "kg (con imputación)",
    "days": "Días entre visitas (suma)",
    "capacity_kg": "Capacidad (kg)",
    "kg_per_day_naive": "kg/día sin corregir censura",
    "kg_per_day": "kg/día (Tobit, S-09)",
    "days_to_fill": "Días hasta llenarse",
    "period_days": "Periodo fijo (días)",
    "group": "Grupo",
}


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


COUNT_SUFFIXES = ("visits", "containers", "days")


def _records(table: pd.DataFrame) -> dict[str, dict[str, float | int]]:
    return {
        str(key): {
            str(col): int(v) if str(col).endswith(COUNT_SUFFIXES) else round(float(v), 4)
            for col, v in row.items()
        }
        for key, row in table.to_dict("index").items()
    }


def fixed_periods() -> dict[str, int]:
    return {waste: wp.fixed_policy_period_days for waste, wp in load_params().waste.items()}


def diagnosis_fill_rates() -> pd.DataFrame:
    year = load_params().validation_split.diagnosis_year
    return fill_rates(load_history(), load_containers(), year, fixed_periods())


def stage_diagnosis() -> Path:
    year = load_params().validation_split.diagnosis_year
    history, containers = load_history(), load_containers()
    by_waste = diagnosis_by_waste(history, containers, year)
    by_container = diagnosis_by_container(history, containers, year)
    rates = fill_rates(history, containers, year, fixed_periods())
    write_workbook(
        RESULTS / "exports" / f"diagnostico_{year}.xlsx",
        {
            "Resumen": by_waste.reset_index().rename(columns=DIAGNOSIS_LABELS),
            "Por contenedor": by_container.reset_index().rename(columns=DIAGNOSIS_LABELS),
            "Ritmo de llenado": rates.round(3).rename(columns=DIAGNOSIS_LABELS),
        },
    )
    payload = {"year": year, "by_waste": _records(by_waste), "heterogeneity": heterogeneity_summary(rates)}
    return write_json(STAGE_RESULTS["diagnosis"], payload)


def planning_moment() -> pd.Timestamp:
    planning = load_params().planning
    return pd.Timestamp(f"{planning.date} {planning.sensor_reading_time}")


def stage_plan_s1() -> Path:
    params = load_params()
    containers, distances = load_containers(), load_distances()
    model = fit_sensor_model(load_sensor_readings(), containers, planning_moment(), params)
    summary: dict[str, Any] = {
        "policy_tau": params.policy.max_overflow_risk_s1,
        "weekday_factors": {
            w: {str(d): round(float(f), 3) for d, f in enumerate(v)} for w, v in model.weekday_factors.items()
        },
        "process_sd_pct": {w: round(v, 2) for w, v in model.process_sd_pct.items()},
    }
    for waste in WASTES:
        selection = sensor_selection(model, params, waste)
        day = plan_day(
            selection,
            containers,
            distances,
            params,
            waste=waste,
            scenario="S1",
            date=params.planning.date,
            params_hash=params_hash(),
            fill_source="measured",
        )
        write_json(RESULTS / "plans" / f"S1_{waste}.json", day.plan.model_dump(mode="json"))
        scenario = ScenarioResult(plan=day.plan, containers=day.states)
        write_json(RESULTS / "scenarios" / f"S1_{waste}.json", scenario.model_dump(mode="json"))
        summary[waste] = day_summary(day)
    return write_json(STAGE_RESULTS["plan_s1"], summary)


FIXED_ROUTE_LABELS = {
    "tipo": "Residuo",
    "fecha": "Fecha",
    "containers": "Contenedores",
    "trips": "Viajes",
    "kg": "kg (S-08)",
    "km": "km",
    "end": "Fin (descargado)",
    "hours": "Horas de conductor",
    "route_cost_eur": "Coste km (€)",
    "driver_cost_eur": "Coste conductor (€)",
    "cost_eur": "Coste total (€)",
    "overflows": "Desbordes",
    "sequence": "Orden de visita (viajes separados por |)",
}


def stage_fixed_routes() -> Path:
    params = load_params()
    days = fixed_route_days(load_history(), load_containers(), load_distances(), params)
    year = params.validation_split.diagnosis_year
    write_workbook(
        RESULTS / "exports" / f"rutas_fijas_{year}.xlsx",
        {"Días de ruta": days.rename(columns=FIXED_ROUTE_LABELS)},
    )
    return write_json(STAGE_RESULTS["fixed_routes"], {"year": year, **fixed_route_summary(days, params)})


GAP_TOLERANCE = 1e-3  # 0,1 %: diferencias por redondear costes a milésimas de euro en OR-Tools


def run_solver_benchmark() -> Path:
    params = load_params()
    containers, distances = load_containers(), load_distances()
    model = fit_sensor_model(load_sensor_readings(), containers, planning_moment(), params)
    cases: list[tuple[str, RoutingProblem]] = []
    for waste in WASTES:
        nodes = nodes_from_selection(sensor_selection(model, params, waste), containers, params)
        cases.append(
            (f"S1 {waste} 23-nov", with_tight_trips(RoutingProblem(waste, nodes, distances, params)))
        )
    for n in params.solver.benchmark_sizes:
        for replicate in (1, 2):
            problem = synthetic_problem(containers, distances, params, n=n, replicate=replicate)
            cases.append((f"TEX n={n} #{replicate}", problem))
    rows = run_benchmark(cases, params.solver.milp_time_limit_s)
    return write_json(
        STAGE_RESULTS["solver_benchmark"],
        {
            "milp_time_limit_s": params.solver.milp_time_limit_s,
            "instances": rows,
            "summary": benchmark_summary(rows),
        },
    )


def run_scale_benchmark_stage() -> Path:
    params = load_params()
    containers, depot = load_containers(), load_depot()
    s1 = json.loads(STAGE_RESULTS["plan_s1"].read_text(encoding="utf-8"))
    # fracción del día del plan con sensores del 23-nov (S-28)
    share = {w: s1[w]["kpis"]["n_containers"] / int((containers["tipo"] == w).sum()) for w in WASTES}
    payload = run_scale_benchmark(jerez_template(containers, depot.lat, depot.lon), share, params)
    return write_json(STAGE_RESULTS["scale_benchmark"], payload)


def benchmark_summary(rows: list[dict[str, Any]]) -> dict[str, Any]:
    solved = [r for r in rows if r["milp_optimal"]]
    timeouts = [r for r in rows if not r["milp_optimal"]]
    return {
        "instances": len(rows),
        "milp_optimal": len(solved),
        "ortools_matches_optimum": sum(r["ortools_gap"] < GAP_TOLERANCE for r in solved),
        "max_gap_when_optimal": max((r["ortools_gap"] for r in solved), default=0.0),
        "milp_timeouts": len(timeouts),
        # en las que el MILP no cierra, ¿la heurística iguala o mejora su mejor solución?
        "ortools_not_worse_on_timeouts": sum(
            r["ortools_eur"] <= r["milp_eur"] * (1 + GAP_TOLERANCE) for r in timeouts
        ),
        "max_bound_gap_on_timeouts": max((r["ortools_gap"] for r in timeouts), default=0.0),
        "largest_milp_solved": max((r["containers"] for r in solved), default=0),
        "smallest_milp_timeout": min((r["containers"] for r in timeouts), default=0),
        "max_ortools_s": max(r["ortools_s"] for r in rows),
        "max_milp_s": max(r["milp_s"] for r in rows),
    }


def stage_eda() -> Path:
    return write_json(STAGE_RESULTS["eda"], eda_summary(interval_rates(load_history(), load_containers())))


def fill_model(until: pd.Timestamp) -> FillModel:
    """Modelo del escenario 2 ajustado con el histórico hasta `until` (S-16 a S-18)."""
    params = load_params()
    anchor = hhmm_to_min(params.operations.shift_start) / (24 * 60)
    return fit_fill_model(
        load_history(), load_containers(), until, anchor, params.estimation.location_prior_sd_log
    )


def _round_states(states: pd.DataFrame) -> list[dict[str, Any]]:
    out = states.reset_index()
    for col in ("last_emptied", "fill_q10", "fill_q50", "fill_q90"):
        out[col] = out[col].dt.strftime("%Y-%m-%dT%H:%M").where(out[col].notna(), None)
    numeric = out.select_dtypes("number").columns.drop(["visits", "capacity_kg"])
    out[numeric] = out[numeric].round(4)
    return [{str(k): v for k, v in row.items()} for row in out.to_dict("records")]


def stage_estimate_s2() -> Path:
    """Estado estimado de cada contenedor a la hora de planificar, solo con el histórico (#14)."""
    params = load_params()
    at = planning_moment()
    model = fill_model(at)
    level = params.estimation.interval_level
    states, by_waste = [], {}
    for waste in WASTES:
        horizon = risk_horizon(params, waste)
        state = model.state(at, horizon, level)
        state = state[state["tipo"] == waste]
        states += _round_states(state.assign(horizon=horizon.strftime("%Y-%m-%dT%H:%M")))
        by_waste[waste] = {
            **model.summary()[waste],
            "risk_horizon": horizon.strftime("%Y-%m-%dT%H:%M"),
            "expected_kg_now": round(float(state["kg_mean"].sum()), 1),
            "expected_full_now": round(float(state["p_full_now"].sum()), 2),
            "expected_full_by_horizon": round(float(state["p_overflow"].sum()), 2),
        }
    write_json(RESULTS / "estimation" / "S2_states.json", states)
    payload = {
        "trained_until": str(at.date()),
        "planning_moment": at.strftime("%Y-%m-%dT%H:%M"),
        "interval_level": level,
        "by_waste": by_waste,
    }
    return write_json(STAGE_RESULTS["estimation_s2"], payload)


def stage_plan_s2() -> Path:
    """Escenario 2: selección con el modelo de llenado y rutas del día de planificación (S-20)."""
    params = load_params()
    containers, distances = load_containers(), load_distances()
    at = planning_moment()
    model = fill_model(at)
    shift_end = at_minute(at, params.operations.shift_end_min)
    summary: dict[str, Any] = {"policy_tau": dict(params.policy.max_overflow_risk_s2)}
    for waste in WASTES:
        selection = model_selection(
            model, params, waste, at=at, horizon=risk_horizon(params, waste), shift_end=shift_end
        )
        day = plan_day(
            selection,
            containers,
            distances,
            params,
            waste=waste,
            scenario="S2",
            date=params.planning.date,
            params_hash=params_hash(),
            fill_source="estimated",
        )
        write_json(RESULTS / "plans" / f"S2_{waste}.json", day.plan.model_dump(mode="json"))
        scenario = ScenarioResult(plan=day.plan, containers=day.states)
        write_json(RESULTS / "scenarios" / f"S2_{waste}.json", scenario.model_dump(mode="json"))
        summary[waste] = day_summary(day)
    return write_json(STAGE_RESULTS["plan_s2"], summary)


EVALUATION_LABELS = {
    "id": "Contenedor",
    "tipo": "Residuo",
    "barrio": "Barrio",
    "capacity_kg": "Capacidad (kg)",
    "kg_mean": "kg estimados (S2)",
    "kg_low": "Límite inferior del intervalo",
    "kg_high": "Límite superior del intervalo",
    "sensor_pct": "Lectura del sensor (%)",
    "sensor_kg": "kg según el sensor",
    "sensor_missing": "Lectura ausente",
    "sensor_saturated": "Sensor al 100 % (censurado)",
    "error_kg": "Error (estimado − sensor, kg)",
    "in_interval": "Lectura dentro del intervalo",
    "p_s2": "P(desborde) según el modelo",
    "p_s1": "P(desborde) según los sensores",
    "s2_collects": "Lo recoge S2",
    "s1_collects": "Lo recoge S1",
    "decision": "Decisión",
}


def _scenario_decisions(scenario: str) -> pd.DataFrame:
    rows = []
    for waste in WASTES:
        result = ScenarioResult.model_validate_json(
            (RESULTS / "scenarios" / f"{scenario}_{waste}.json").read_text(encoding="utf-8")
        )
        trips = result.plan.trips if result.plan else []
        visited = {s.container_id for t in trips for s in t.stops}
        rows += [{"id": c.id, "p": c.overflow_prob, "collects": c.id in visited} for c in result.containers]
    return pd.DataFrame(rows).set_index("id")


def stage_evaluate_s2() -> Path:
    """Escenario 2 frente a las lecturas reales del día de planificación (#17). Solo evalúa, no decide."""
    at = planning_moment()
    states = pd.read_json(RESULTS / "estimation" / "S2_states.json").set_index("id")
    containers = load_containers().set_index("id")
    estimates = states[["tipo", "capacity_kg", "kg_mean", "kg_low", "kg_high"]].join(containers["barrio"])
    s1, s2 = _scenario_decisions("S1"), _scenario_decisions("S2")
    decisions = pd.DataFrame(
        {"p_s1": s1["p"], "p_s2": s2["p"], "s1_collects": s1["collects"], "s2_collects": s2["collects"]}
    )
    table = sensor_check(estimates, readings_at(load_sensor_readings(), at), decisions)
    out = table.reset_index()[list(EVALUATION_LABELS)]
    numeric = out.select_dtypes("number").columns
    out[numeric] = out[numeric].round(4)
    write_json(
        RESULTS / "evaluation" / "S2_vs_sensors.json",
        [{str(k): (None if pd.isna(v) else v) for k, v in row.items()} for row in out.to_dict("records")],
    )
    write_workbook(
        RESULTS / "exports" / "evaluacion_s2_sensores.xlsx",
        {"Contenedores": out.rename(columns=EVALUATION_LABELS)},
    )
    payload = {"reading_moment": at.strftime("%Y-%m-%dT%H:%M"), "by_waste": sensor_check_summary(table)}
    return write_json(STAGE_RESULTS["evaluation_s2"], payload)


VALIDATION_LABELS = {
    "fecha": "Fecha",
    "id": "Contenedor",
    "tipo": "Residuo",
    "dias_desde_ultima": "Días desde la visita anterior",
    "kg_recogidos": "kg recogidos (real)",
    "estado_observado": "Estado observado",
    "capacity_kg": "Capacidad (kg)",
    "kg_pred": "kg previstos (esperanza topada)",
    "kg_low": "Límite inferior del intervalo",
    "kg_high": "Límite superior del intervalo",
    "p_overflow": "P(desborde en la visita)",
    "kg_naive": "kg previstos (referencia ingenua)",
    "overflow": "Desbordado (real)",
    "alarm": "Alarma (P ≥ umbral)",
    "in_mae": "Entra en el MAE",
    "new_container": "Instalado en 2026",
    "abs_error": "|error| (kg)",
}


def stage_validate_s2() -> Path:
    """Validación temporal del escenario 2: entrena hasta el corte y predice las visitas posteriores (#15)."""
    params = load_params()
    containers = load_containers()
    level, thresholds = params.estimation.interval_level, params.policy.max_overflow_risk_s2
    model = fill_model(pd.Timestamp(params.validation_split.train_until))
    visits = predict_visits(model, load_history(), containers, level)
    summary = validation_summary(visits, thresholds, level)
    table = visits.assign(
        fecha=visits["fecha"].dt.date,
        alarm=visits["p_overflow"] >= visits["tipo"].map(thresholds),
        abs_error=(visits["kg_pred"] - visits["kg_recogidos"]).abs().where(visits["in_mae"]),
    )[list(VALIDATION_LABELS)]
    numeric = table.select_dtypes("number").columns
    table[numeric] = table[numeric].round(4)
    confusion = pd.DataFrame(
        [{"Residuo": w, **v["confusion"]} for w, v in summary["by_waste"].items()]
    ).rename(
        columns={
            "anticipated": "Desbordes anticipados",
            "missed": "Desbordes no anticipados",
            "false_alarms": "Falsas alarmas",
            "quiet_ok": "Sin alarma ni desborde",
        }
    )
    write_workbook(
        RESULTS / "exports" / "validacion_s2.xlsx",
        {"Visitas": table.rename(columns=VALIDATION_LABELS), "Matriz de confusión": confusion},
    )
    return write_json(
        STAGE_RESULTS["validation_s2"],
        {"trained_until": str(params.validation_split.train_until), **summary},
    )


def _curve_records(df: pd.DataFrame) -> list[dict[str, Any]]:
    return [{str(k): v for k, v in row.items()} for row in df.round(4).to_dict("records")]


def stage_risk_threshold() -> Path:
    """Riesgo máximo del escenario 2 por residuo con la curva de coste frente al umbral (#16, S-03, S-22).

    El umbral se elige solo con la validación temporal; la curva del día y su contraste con los sensores
    (riesgo de S1, como en S-21) se publican para verificar, no deciden."""
    params = load_params()
    containers, distances = load_containers(), load_distances()
    analysis = params.threshold_analysis
    validation_model = fill_model(pd.Timestamp(params.validation_split.train_until))
    visits = predict_visits(validation_model, load_history(), containers, params.estimation.interval_level)
    at = planning_moment()
    model = fill_model(at)
    shift_end = at_minute(at, params.operations.shift_end_min)
    sensor_risk = _scenario_decisions("S1")["p"]
    payload: dict[str, Any] = {"by_waste": {}}
    curves: dict[str, Any] = {}
    for waste in WASTES:
        overflow_cost = params.waste[waste].overflow_cost_eur
        costs = visit_cost(containers, distances, params, waste)
        median_cost = float(costs.median())
        val_curve = validation_cost_curve(
            visits[visits["tipo"] == waste],
            validation_grid(analysis.validation_grid_step),
            median_cost,
            overflow_cost,
        )
        chosen = choose_threshold(val_curve)
        current = params.policy.max_overflow_risk_s2[waste]
        horizon = risk_horizon(params, waste)

        def plan_for(tau: float, waste: Waste = waste, horizon: pd.Timestamp = horizon) -> DayResult:
            selection = model_selection(
                model, params, waste, at=at, horizon=horizon, shift_end=shift_end, threshold=tau
            )
            return plan_day(
                selection,
                containers,
                distances,
                params,
                waste=waste,
                scenario="S2",
                date=params.planning.date,
                params_hash=params_hash(),
                fill_source="estimated",
            )

        grid = sorted({*analysis.day_grid, chosen, current})
        curve = day_curve(plan_for, grid, overflow_cost, sensor_risk)
        at_chosen = curve.loc[curve["threshold"] == chosen].iloc[0]
        payload["by_waste"][waste] = {
            "visit_cost_eur": {
                "median": round(median_cost, 2),
                "p10": round(float(costs.quantile(0.1)), 2),
                "p90": round(float(costs.quantile(0.9)), 2),
            },
            "overflow_cost_eur": overflow_cost,
            "break_even_risk": round(break_even_risk(median_cost, overflow_cost), 4),
            "recommended": chosen,
            "current": current,
            "validation_cost_at_recommended": round(float(val_curve["cost_eur"].min()), 2),
            "day_at_recommended": {
                "postponed": int(at_chosen["postponed"]),
                "operating_cost_eur": round(float(at_chosen["operating_cost_eur"]), 2),
                "expected_overflows": round(float(at_chosen["expected_overflows"]), 3),
                "expected_overflows_sensors": round(float(at_chosen["expected_overflows_sensors"]), 3),
                "total_cost_eur": round(float(at_chosen["total_cost_eur"]), 2),
                "total_cost_sensors_eur": round(float(at_chosen["total_cost_sensors_eur"]), 2),
            },
        }
        curves[waste] = {"validation": _curve_records(val_curve), "day": _curve_records(curve)}
    write_json(RISK_CURVES_PATH, curves)
    return write_json(STAGE_RESULTS["risk_threshold"], payload)


def _same_day(params: Any) -> dict[str, Any]:
    """El 23-nov con los dos escenarios: coste y desbordes esperados medidos con los sensores (S-21)."""
    s1 = json.loads(STAGE_RESULTS["plan_s1"].read_text(encoding="utf-8"))
    s2 = json.loads(STAGE_RESULTS["plan_s2"].read_text(encoding="utf-8"))
    ev = json.loads(STAGE_RESULTS["evaluation_s2"].read_text(encoding="utf-8"))["by_waste"]
    out: dict[str, Any] = {}
    for waste in WASTES:
        cost = params.waste[waste].overflow_cost_eur
        rows = {
            "S1": (s1[waste]["kpis"]["cost_eur"], s1[waste]["kpis"]["expected_overflows"]),
            "S2": (s2[waste]["kpis"]["cost_eur"], ev[waste]["expected_overflows_by_sensors"]),
        }
        out[waste] = {
            k: {
                "operating_cost_eur": op,
                "expected_overflows": round(eo, 3),
                "total_cost_eur": round(op + eo * cost, 2),
            }
            for k, (op, eo) in rows.items()
        }
    return out


def stage_economics() -> Path:
    """Tres políticas con los depósitos reales de los sensores y su coste anual (#18, S-23 a S-25)."""
    params = load_params()
    e = params.economics
    containers, history = load_containers(), load_history()
    deposits = reconstruct_deposits(
        load_sensor_readings(), containers, params, e.backtest_from, e.backtest_to
    )
    model = fit_fill_model(
        history,
        containers,
        pd.Timestamp(e.backtest_from) - pd.Timedelta(days=1),
        hhmm_to_min(params.operations.shift_start) / (24 * 60),
        params.estimation.location_prior_sd_log,
    )
    inputs = BacktestInputs(
        backtest_params(params),
        containers,
        load_distances(),
        load_sensor_readings(),
        history,
        model,
        deposits,
    )
    days = run_backtest(inputs, {"fixed": fixed_planner, "S1": s1_planner, "S2": s2_planner})
    totals = window_totals(days)
    weeks = len(deposits.pct.index) / 7
    seasonal: dict[str, float] = {
        w: seasonal_factor(model.summary()[w]["monthly_factor"], e.backtest_from, e.backtest_to)  # type: ignore[arg-type]
        for w in WASTES
    }
    n_sensors = int(containers["tipo"].isin(WASTES).sum())
    annual = annual_comparison(totals, params, weeks, seasonal, n_sensors)
    window = history[
        (history["fecha"].dt.date >= e.backtest_from) & (history["fecha"].dt.date <= e.backtest_to)
    ]
    real_overflows = window[window["estado_observado"] == "desbordado"].groupby("tipo").size()
    out = days.assign(fecha=days["fecha"].astype(str)).round(3)
    write_json(RESULTS / "economics" / "backtest_days.json", _curve_records(out))
    write_comparison_workbook(
        RESULTS / "exports" / "comparativa_sensores.xlsx",
        params,
        totals=totals,
        weeks_simulated=weeks,
        seasonal=seasonal,
        n_sensors=n_sensors,
    )
    payload = {
        "backtest_from": str(e.backtest_from),
        "backtest_to": str(e.backtest_to),
        "weeks_simulated": round(weeks, 3),
        "deposits_from_rate_share": {
            w: round(
                float(
                    deposits.from_rate[[c for c in deposits.from_rate.columns if str(c).startswith(w)]]
                    .to_numpy()
                    .mean()
                ),
                4,
            )
            for w in WASTES
        },
        "window": {
            policy: {w: {k: round(v, 2) for k, v in totals[policy][w].items()} for w in WASTES}
            for policy in ("fixed", "S1", "S2")
        },
        "fixed_real_overflows": {w: int(real_overflows.get(w, 0)) for w in WASTES},
        "annual": annual,
        "same_day": _same_day(params),
    }
    return write_json(STAGE_RESULTS["economics"], payload)


def stage_route_sheets() -> Path:
    """Hoja de ruta del conductor en Excel y PDF para cada escenario y residuo (#22)."""
    for scenario in SCENARIOS:
        for waste in WASTES:
            plan = DailyPlan.model_validate_json((RESULTS / "plans" / f"{scenario}_{waste}.json").read_text())
            name = sheet_name(plan)
            write_route_sheet_xlsx(plan, ROUTE_SHEETS / f"{name}.xlsx")
            write_route_sheet_pdf(plan, ROUTE_SHEETS / f"{name}.pdf")
    return ROUTE_SHEETS


def stage_partial_sensors() -> Path:
    """Ranking de contenedores por ahorro anual de un sensor y número óptimo de sensores (#19, S-26)."""
    params = load_params()
    containers = load_containers()
    validation = json.loads(STAGE_RESULTS["validation_s2"].read_text(encoding="utf-8"))["by_waste"]
    coverage = {w: float(validation[w]["coverage"]) for w in WASTES}
    at = planning_moment()
    values = sensor_values(fill_model(at), containers, load_distances(), params, at=at, coverage=coverage)
    summary = partial_summary(values, params, coverage, PARTIAL_TOP)
    # contraste con la simulación de #18: mismas visitas anuales y mismo ahorro total, por otro camino
    economics = json.loads(STAGE_RESULTS["economics"].read_text(encoding="utf-8"))
    annual, window = economics["annual"], economics["window"]
    summary["backtest_check"] = {
        "sensor_saving_eur": annual["sensor_saving_eur"],
        "visits_per_year": {
            p: {
                w: round(window[p][w]["visits"] * annual["scale_to_year"] * annual["seasonal_factor"][w], 1)
                for w in WASTES
            }
            for p in ("S1", "S2")
        },
    }
    curve = coverage_curve(values, summary["sensor_annual_cost_eur"])
    write_json(
        PARTIAL_RANKING_PATH,
        {"ranking": _curve_records(values.round(4)), "curve": _curve_records(curve.round(2))},
    )
    return write_json(STAGE_RESULTS["partial_sensors"], summary)


def stage_sensitivity() -> Path:
    """Barrido, tornado y umbral exacto de la sensorización parcial frente a cada parámetro (#20, S-27)."""
    params = load_params()
    containers, distances = load_containers(), load_distances()
    validation = json.loads(STAGE_RESULTS["validation_s2"].read_text(encoding="utf-8"))["by_waste"]
    coverage = {w: float(validation[w]["coverage"]) for w in WASTES}
    at = planning_moment()
    model = fill_model(at)
    s = params.sensitivity
    result = analyse(
        lambda p: sensor_values(model, containers, distances, p, at=at, coverage=coverage),
        params,
        s.parameters,
        relative_range=s.relative_range,
        grid_points=s.grid_points,
        tolerance=s.bisection_tolerance,
    )
    sweeps = pd.DataFrame(result.pop("sweeps"))
    write_json(SENSITIVITY_SWEEPS_PATH, {"sweeps": _curve_records(sweeps)})
    payload = {
        "relative_range": s.relative_range,
        "bisection_tolerance": s.bisection_tolerance,
        "base": {
            **result["base"],
            "net_saving_eur": round(result["base"]["net_saving_eur"], 2),
            "all_sensors_net_eur": round(result["base"]["all_sensors_net_eur"], 2),
        },
        "tornado": _curve_records(pd.DataFrame(result["tornado"])),
    }
    thresholds: list[dict[str, Any]] = [
        {k: round(v, 4) if isinstance(v, float) else v for k, v in row.items()}
        for row in result["thresholds"]
    ]
    payload["thresholds"] = thresholds
    first = {
        d: next((t for t in thresholds if t["decision"] == d), None)
        for d in ("any_sensor", "n_sensors", "all_sensors")
    }
    payload["first_change"] = first
    return write_json(STAGE_RESULTS["sensitivity"], payload)


def stage_results() -> dict[str, Any]:
    return {
        key: json.loads(path.read_text(encoding="utf-8"))
        for key, path in STAGE_RESULTS.items()
        if path.exists()
    }


def stage_metrics() -> Path:
    payload = {"params_hash": params_hash(), "data": data_facts(), **stage_results()}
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


def sync_assumptions_doc(*, write: bool = True) -> bool:
    """Regenera la tabla de config/SUPUESTOS.md; devuelve si había cambios."""
    text = ASSUMPTIONS_DOC.read_text(encoding="utf-8")
    # sin las marcas no habría nada que comprobar y el test pasaría en falso
    if ASSUMPTIONS_START not in text or ASSUMPTIONS_END not in text:
        raise ValueError(f"Faltan las marcas de la tabla de supuestos en {ASSUMPTIONS_DOC.name}")
    head, rest = text.split(ASSUMPTIONS_START, 1)
    _, tail = rest.split(ASSUMPTIONS_END, 1)
    new = f"{head}{ASSUMPTIONS_START}\n{assumptions_markdown()}\n{ASSUMPTIONS_END}{tail}"
    if write and new != text:
        ASSUMPTIONS_DOC.write_text(new, encoding="utf-8")
    return new != text
