"""comparativa_sensores.xlsx: entradas editables y fórmulas vivas que recalculan el saldo de los sensores."""

from __future__ import annotations

from collections.abc import Mapping
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill

from madre_coraje.economics.comparison import MONTHS_PER_YEAR, POLICY_LABELS, Totals
from madre_coraje.exports.excel import normalize_workbook
from madre_coraje.params import Params

WASTE_LABELS = {"TEX": "Textil", "ACE": "Aceite"}
INPUT_FILL = PatternFill("solid", fgColor="FFF2CC")
BOLD = Font(bold=True)

# Celdas de la hoja «Entradas» (las fórmulas las citan por nombre de celda)
INPUTS = {
    "install": "B2",
    "monthly": "B3",
    "life": "B4",
    "n_sensors": "B5",
    "weeks_year": "B6",
    "weeks_sim": "B7",
    "overflow_TEX": "B8",
    "overflow_ACE": "B9",
    "seasonal_TEX": "B10",
    "seasonal_ACE": "B11",
}
SIM_ROWS = {(p, w): 2 + 2 * i + j for i, p in enumerate(POLICY_LABELS) for j, w in enumerate(WASTE_LABELS)}
# Celdas de resultado de la hoja «Comparativa» que comprueban los tests
RESULT_CELLS = {
    "total_fixed": "G8",
    "total_S1": "G9",
    "total_S2": "G10",
    "sensor_annual_cost_eur": "B13",
    "sensor_saving_eur": "B14",
    "sensor_balance_eur": "B15",
    "break_even_install_cost_eur": "B16",
}


def write_comparison_workbook(
    path: Path,
    params: Params,
    *,
    totals: Totals,
    weeks_simulated: float,
    seasonal: Mapping[str, float],
    n_sensors: int,
) -> Path:
    wb = Workbook()
    _inputs_sheet(wb, params, weeks_simulated, seasonal, n_sensors)
    _simulation_sheet(wb, totals)
    _comparison_sheet(wb)
    path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(path)
    normalize_workbook(path)
    return path


def _inputs_sheet(
    wb: Workbook, params: Params, weeks_simulated: float, seasonal: Mapping[str, float], n_sensors: int
) -> None:
    ws = wb.active
    ws.title = "Entradas"
    ws.append(["Entrada (celdas amarillas editables)", "Valor", "Fuente"])
    s, e = params.sensors, params.economics
    values = [
        ("Instalación de un sensor (€)", s.install_cost_eur, "ENUNCIADO#datos-de-la-operacion"),
        ("Cuota mensual por sensor (€)", s.monthly_cost_eur, "ENUNCIADO#datos-de-la-operacion"),
        ("Vida útil del sensor (años)", s.lifetime_years, "ENUNCIADO#datos-de-la-operacion"),
        ("Sensores instalados", n_sensors, "ENUNCIADO#el-problema-la-recogida-en-jerez"),
        ("Semanas de recogida al año", e.weeks_per_year, "S-25"),
        ("Semanas simuladas", weeks_simulated, "S-23"),
        (
            "Coste de un desborde de textil (€)",
            params.waste["TEX"].overflow_cost_eur,
            "ENUNCIADO#datos-de-la-operacion",
        ),
        (
            "Coste de un desborde de aceite (€)",
            params.waste["ACE"].overflow_cost_eur,
            "ENUNCIADO#datos-de-la-operacion",
        ),
        ("Factor estacional del textil (año / periodo)", round(seasonal["TEX"], 6), "S-25"),
        ("Factor estacional del aceite (año / periodo)", round(seasonal["ACE"], 6), "S-25"),
    ]
    for label, value, source in values:
        ws.append([label, value, source])
    for key, cell in INPUTS.items():
        assert ws[cell].value is not None, key
        ws[cell].fill = INPUT_FILL
    _style(ws, [48, 12, 40])


def _simulation_sheet(wb: Workbook, totals: Totals) -> None:
    ws = wb.create_sheet("Simulación")
    ws.append(
        [
            "Política",
            "Residuo",
            "Coste operativo del periodo (€)",
            "Desbordes del periodo",
            "kg recogidos",
            "Visitas",
        ]
    )
    for (policy, waste), row in sorted(SIM_ROWS.items(), key=lambda kv: kv[1]):
        t = totals[policy][waste]
        ws.append(
            [
                POLICY_LABELS[policy],
                WASTE_LABELS[waste],
                round(float(t["operating_cost_eur"]), 2),
                int(t["overflows"]),
                round(float(t["kg"]), 1),
                int(t["visits"]),
            ]
        )
        assert ws.max_row == row
    _style(ws, [28, 10, 30, 22, 14, 10])


def _comparison_sheet(wb: Workbook) -> None:
    ws = wb.create_sheet("Comparativa")
    i = {k: f"Entradas!${v[0]}${v[1:]}" for k, v in INPUTS.items()}
    ws.append(
        [
            "Política",
            "Residuo",
            "Coste operativo anual (€)",
            "Desbordes al año",
            "Coste de desbordes (€)",
            "Total residuo (€)",
            "Total política (€)",
        ]
    )
    for (policy, waste), row in sorted(SIM_ROWS.items(), key=lambda kv: kv[1]):
        scale = f"{i['weeks_year']}/{i['weeks_sim']}*{i[f'seasonal_{waste}']}"
        ws.append(
            [
                POLICY_LABELS[policy],
                WASTE_LABELS[waste],
                f"=Simulación!C{row}*{scale}",
                f"=Simulación!D{row}*{scale}",
                f"=D{row}*{i[f'overflow_{waste}']}",
                f"=C{row}+E{row}",
            ]
        )
    for k, policy in enumerate(POLICY_LABELS):
        first = SIM_ROWS[(policy, "TEX")]
        ws.cell(row=8 + k, column=1, value=POLICY_LABELS[policy]).font = BOLD
        ws.cell(row=8 + k, column=7, value=f"=F{first}+F{first + 1}").font = BOLD
    ws["A12"] = "Sensores en los 90 contenedores"
    ws["A12"].font = BOLD
    rows = [
        (
            "Coste anual de los sensores (€)",
            f"={i['n_sensors']}*({i['install']}/{i['life']}+{MONTHS_PER_YEAR}*{i['monthly']})",
        ),
        ("Ahorro anual de los sensores: escenario 2 − escenario 1 (€)", "=G10-G9"),
        ("Saldo anual: ahorro − coste de los sensores (€)", "=B14-B13"),
        (
            "Instalación por sensor con la que el saldo es 0 (€)",
            f"={i['life']}*(B14/{i['n_sensors']}-{MONTHS_PER_YEAR}*{i['monthly']})",
        ),
        ("¿Compensa sensorizar?", '=IF(B15>0,"Sí","No")'),
    ]
    for k, (label, formula) in enumerate(rows, start=13):
        ws.cell(row=k, column=1, value=label)
        ws.cell(row=k, column=2, value=formula).font = BOLD
    _style(ws, [56, 14, 24, 16, 20, 16, 16])


def _style(ws, widths: list[int]) -> None:  # type: ignore[no-untyped-def]
    for cell in ws[1]:
        cell.font = BOLD
    for k, width in enumerate(widths):
        ws.column_dimensions[chr(ord("A") + k)].width = width
