"""Contenido de la hoja de ruta del conductor (#22), común al Excel y al PDF."""

from __future__ import annotations

from dataclasses import dataclass

from madre_coraje.contracts import DailyPlan
from madre_coraje.params import min_to_hhmm

SCENARIO_LABEL = {"S1": "Escenario 1 · con sensores", "S2": "Escenario 2 · sin sensores"}
WASTE_LABEL = {"TEX": "Textil", "ACE": "Aceite"}
RESTRICTED_BARRIO = "Centro"
COLUMNS = ("Viaje", "Orden", "Contenedor", "Barrio", "Llegada", "kg esperados", "Hecho")


@dataclass(frozen=True)
class SheetRow:
    trip: int
    order: int
    container_id: str
    barrio: str
    arrival: str
    expected_kg: float
    restricted: bool


@dataclass(frozen=True)
class TripLine:
    index: int
    start: str
    end: str
    kg: float
    km: float
    rows: list[SheetRow]

    @property
    def summary(self) -> str:
        return (
            f"Viaje {self.index}: sale {self.start}, vuelve y descarga hasta las {self.end} · "
            f"{fmt_kg(self.kg)} kg · {fmt_km(self.km)} km"
        )


@dataclass(frozen=True)
class RouteSheet:
    title: str
    subtitle: str
    vehicle: str
    notes: list[str]
    trips: list[TripLine]
    postponed: list[str]
    totals: dict[str, str]


def fmt_kg(kg: float) -> str:
    return f"{kg:,.0f}".replace(",", ".")


def fmt_km(km: float) -> str:
    return f"{km:.1f}".replace(".", ",")


def fmt_date(plan: DailyPlan) -> str:
    return plan.date.strftime("%d/%m/%Y")


def route_sheet(plan: DailyPlan) -> RouteSheet:
    """Lo que lleva el conductor: paradas en orden por viaje, la ventana de Centro y lo que se aplaza."""
    ctx = plan.context
    trips = [
        TripLine(
            index=t.index,
            start=min_to_hhmm(t.start_min),
            end=min_to_hhmm(t.end_min),
            kg=sum(s.expected_kg for s in t.stops),
            km=t.km,
            rows=[
                SheetRow(
                    trip=t.index,
                    order=s.order,
                    container_id=s.container_id,
                    barrio=s.barrio,
                    arrival=min_to_hhmm(s.arrival_min),
                    expected_kg=s.expected_kg,
                    restricted=s.barrio == RESTRICTED_BARRIO,
                )
                for s in t.stops
            ],
        )
        for t in plan.trips
    ]
    notes = []
    if ctx is not None:
        notes.append(f"Salida de la base (Guadalcacín) a las {min_to_hhmm(ctx.shift_start_min)}.")
        if any(r.restricted for t in trips for r in t.rows):
            limit = min_to_hhmm(ctx.restricted_end_min)
            notes.append(f"* Centro, calles peatonales: empezar a vaciar antes de las {limit}.")
        notes.append(
            f"Al acabar cada viaje, descarga en la base ({ctx.unload_min:.0f} min). "
            f"Siguiente ruta: {ctx.next_opportunity.strftime('%d/%m/%Y')}."
        )
    k = plan.kpis
    return RouteSheet(
        title=f"Hoja de ruta · {WASTE_LABEL[plan.waste]} · {fmt_date(plan)}",
        subtitle=SCENARIO_LABEL[plan.scenario],
        vehicle=(
            f"{ctx.vehicle.capitalize()} · carga útil {fmt_kg(ctx.vehicle_capacity_kg)} kg"
            if ctx
            else plan.waste
        ),
        notes=notes,
        trips=trips,
        postponed=plan.postponed,
        totals={
            "Contenedores": str(k.n_containers),
            "kg esperados": fmt_kg(k.kg),
            "km": fmt_km(k.km),
            "Fin de la jornada": min_to_hhmm(k.end_min) if k.end_min is not None else "—",
        },
    )


def sheet_name(plan: DailyPlan) -> str:
    return f"hoja_ruta_{plan.scenario}_{plan.waste}"
