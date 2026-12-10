from __future__ import annotations

import typer

from madre_coraje import pipeline, theme
from madre_coraje.io.db import build_database
from madre_coraje.io.paths import verify_raw

app = typer.Typer(no_args_is_help=True, help="Pipeline del caso Madre Coraje")


@app.command("check-raw")
def check_raw() -> None:
    """Falla si algún CSV de data/raw/ difiere de data/checksums.sha256."""
    modified = verify_raw()
    if modified:
        typer.echo(f"data/raw modificado: {', '.join(modified)}", err=True)
        raise typer.Exit(1)
    typer.echo("data/raw intacto")


@app.command("build-db")
def build_db() -> None:
    """Construye data/processed/madre_coraje.duckdb desde data/raw y sql/."""
    typer.echo(build_database())


@app.command("network")
def network() -> None:
    """Escribe results/network.json para el front."""
    typer.echo(pipeline.stage_network())


@app.command("contracts")
def contracts() -> None:
    """Exporta el JSON Schema de los contratos para generar los tipos TS."""
    typer.echo(pipeline.stage_contracts())


@app.command("diagnosis")
def diagnosis() -> None:
    """Diagnóstico del año de params (2025): results/diagnosis.json y export a Excel."""
    typer.echo(pipeline.stage_diagnosis())


@app.command("plan-s1")
def plan_s1() -> None:
    """Escenario 1: selección con sensores y rutas del día de planificación para textil y aceite."""
    typer.echo(pipeline.stage_plan_s1())


@app.command("fixed-routes")
def fixed_routes() -> None:
    """Reconstruye las rutas fijas del año de diagnóstico: km, horas y coste por kg (S-13)."""
    typer.echo(pipeline.stage_fixed_routes())


@app.command("benchmark")
def benchmark() -> None:
    """OR-Tools frente a MILP exacto (HiGHS) por tamaño de instancia. Fuera de dvc: mide tiempos (S-14)."""
    typer.echo(pipeline.run_solver_benchmark())


@app.command("scale-benchmark")
def scale_benchmark() -> None:
    """Un día de una red sintética de 20 naves y 1.512 contenedores, nave a nave. Fuera de dvc (S-28)."""
    typer.echo(pipeline.run_scale_benchmark_stage())


@app.command("eda")
def eda() -> None:
    """Estacionalidad, colegios, eventos del aceite y tendencia en el histórico (#13)."""
    typer.echo(pipeline.stage_eda())


@app.command("estimate-s2")
def estimate_s2() -> None:
    """Escenario 2: estima el llenado de cada contenedor con el histórico (#14)."""
    typer.echo(pipeline.stage_estimate_s2())


@app.command("validate-s2")
def validate_s2() -> None:
    """Escenario 2: valida el modelo entrenado hasta el 31-ago con las visitas posteriores (#15)."""
    typer.echo(pipeline.stage_validate_s2())


@app.command("plan-s2")
def plan_s2() -> None:
    """Escenario 2: selección con el modelo de llenado y rutas del día de planificación (S-20)."""
    typer.echo(pipeline.stage_plan_s2())


@app.command("evaluate-s2")
def evaluate_s2() -> None:
    """Escenario 2 frente a las lecturas reales del 23-nov: error por contenedor y decisiones (S-21)."""
    typer.echo(pipeline.stage_evaluate_s2())


@app.command("risk-threshold")
def risk_threshold() -> None:
    """Riesgo máximo del escenario 2 por residuo y curva de coste frente al umbral (S-03, S-22)."""
    typer.echo(pipeline.stage_risk_threshold())


@app.command("economics")
def economics() -> None:
    """Simula rutas fijas, escenario 1 y escenario 2 sobre las semanas con sensores y su coste anual (#18)."""
    typer.echo(pipeline.stage_economics())


@app.command("route-sheets")
def route_sheets() -> None:
    """Hojas de ruta del conductor en Excel y PDF (#22)."""
    typer.echo(pipeline.stage_route_sheets())


@app.command("partial-sensors")
def partial_sensors() -> None:
    """Qué contenedores sensorizar si solo se hace una parte y cuántos compensan (#19)."""
    typer.echo(pipeline.stage_partial_sensors())


@app.command()
def sensitivity() -> None:
    """Parámetro que cambia la sensorización parcial y valor exacto del cambio (#20)."""
    typer.echo(pipeline.stage_sensitivity())


@app.command("metrics")
def metrics() -> None:
    """Escribe results/metrics.json (fuente de todas las cifras de docs y slides)."""
    typer.echo(pipeline.stage_metrics())


@app.command("docs-sync")
def docs_sync(
    check: bool = typer.Option(False, help="Falla si config/SUPUESTOS.md no está al día"),
) -> None:
    """Regenera la tabla de config/SUPUESTOS.md desde config/assumptions.yaml."""
    changed = pipeline.sync_assumptions_doc(write=not check)
    if check and changed:
        typer.echo("config/SUPUESTOS.md desactualizado: ejecuta `uv run mc docs-sync`", err=True)
        raise typer.Exit(1)


@app.command("tokens")
def tokens() -> None:
    """Genera CSS, TS y _brand.yml de Quarto desde design/tokens.json."""
    for path in theme.build():
        typer.echo(path)
