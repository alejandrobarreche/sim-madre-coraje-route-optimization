"""Hoja de ruta del conductor en Excel (#22): A4 vertical, imprimible en blanco y negro."""

from __future__ import annotations

from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.page import PageMargins

from madre_coraje.contracts import DailyPlan
from madre_coraje.exports.excel import normalize_workbook
from madre_coraje.exports.route_sheet import COLUMNS, route_sheet

THIN = Side(style="thin", color="000000")
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
GREY = PatternFill("solid", fgColor="D9D9D9")  # gris claro: se distingue al imprimir en blanco y negro
WIDTHS = (8, 7, 13, 22, 9, 13, 8)
CHECKBOX = "☐"


def write_route_sheet_xlsx(plan: DailyPlan, path: Path) -> Path:
    sheet = route_sheet(plan)
    wb = Workbook()
    ws = wb.active
    ws.title = "Hoja de ruta"
    ws.append([f"Vuelta · {sheet.title}"])
    ws["A1"].font = Font(size=15, bold=True)
    ws.append([f"{sheet.subtitle} · {sheet.vehicle}"])
    for note in sheet.notes:
        ws.append([note])
    ws.append([])
    header_row = ws.max_row + 1
    ws.append(list(COLUMNS))
    for cell in ws[header_row]:
        cell.font, cell.fill, cell.border = Font(bold=True), GREY, BOX
        cell.alignment = Alignment(horizontal="center")
    for trip in sheet.trips:
        for r in trip.rows:
            ws.append(
                [
                    r.trip,
                    r.order,
                    r.container_id,
                    f"{r.barrio} *" if r.restricted else r.barrio,
                    r.arrival,
                    round(r.expected_kg),
                    CHECKBOX,
                ]
            )
            for cell in ws[ws.max_row]:
                cell.border = BOX
            ws.cell(ws.max_row, 3).font = Font(bold=True)
            ws.cell(ws.max_row, 7).alignment = Alignment(horizontal="center")
        ws.append([trip.summary])
        ws.cell(ws.max_row, 1).font = Font(italic=True)
    ws.append([])
    ws.append(["Aplazados: " + (", ".join(sheet.postponed) if sheet.postponed else "ninguno")])
    ws.cell(ws.max_row, 1).font = Font(bold=True)
    ws.append([" · ".join(f"{k}: {v}" for k, v in sheet.totals.items())])
    for i, width in enumerate(WIDTHS, start=1):
        ws.column_dimensions[chr(64 + i)].width = width
    ws.freeze_panes = ws.cell(header_row + 1, 1)
    ws.print_title_rows = f"{header_row}:{header_row}"
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.orientation = ws.ORIENTATION_PORTRAIT
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_margins = PageMargins(left=0.5, right=0.5, top=0.6, bottom=0.6)
    ws.oddFooter.center.text = "Vuelta · Caso Madre Coraje · &P de &N"
    path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(path)
    normalize_workbook(path)
    return path
