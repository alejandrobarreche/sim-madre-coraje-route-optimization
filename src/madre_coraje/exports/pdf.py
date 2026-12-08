"""Hoja de ruta del conductor en PDF con Typst (#22): A4, imprimible en blanco y negro."""

from __future__ import annotations

import json
from pathlib import Path

import typst

from madre_coraje.contracts import DailyPlan
from madre_coraje.exports.route_sheet import COLUMNS, fmt_kg, route_sheet
from madre_coraje.params import ROOT

TEMPLATE = Path(__file__).with_name("hoja_ruta.typ")
LOGO = ROOT / "design" / "logo.svg"


def route_sheet_data(plan: DailyPlan) -> dict[str, object]:
    sheet = route_sheet(plan)
    return {
        "title": sheet.title,
        "subtitle": sheet.subtitle,
        "vehicle": sheet.vehicle,
        "notes": sheet.notes,
        "columns": list(COLUMNS),
        # Typst resuelve las rutas absolutas desde `root`
        "logo": "/" + LOGO.relative_to(ROOT).as_posix(),
        "trips": [
            {
                "rows": [
                    {
                        "trip": r.trip,
                        "order": r.order,
                        "container_id": r.container_id,
                        "barrio": f"{r.barrio} *" if r.restricted else r.barrio,
                        "arrival": r.arrival,
                        "kg": fmt_kg(r.expected_kg),
                    }
                    for r in t.rows
                ],
                "summary": t.summary,
            }
            for t in sheet.trips
        ],
        "postponed": ", ".join(sheet.postponed) if sheet.postponed else "ninguno",
        "totals": list(sheet.totals.items()),
    }


def write_route_sheet_pdf(plan: DailyPlan, path: Path) -> Path:
    """Compila con las fuentes que trae Typst y no las del sistema: mismos bytes en cualquier máquina."""
    path.parent.mkdir(parents=True, exist_ok=True)
    typst.compile(
        str(TEMPLATE),
        output=str(path),
        root=str(ROOT),
        ignore_system_fonts=True,
        sys_inputs={"data": json.dumps(route_sheet_data(plan), ensure_ascii=False)},
    )
    return path
