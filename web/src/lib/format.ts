import type { DailyPlan, Stop, Trip } from "../contracts/types";
import { tokens } from "../styles/tokens";

// "always": en español 1400 no lleva separador por defecto; el informe escribe 1.400
const number0 = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0, useGrouping: "always" });
const number1 = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  useGrouping: "always",
});
const number2 = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: "always",
});
const euro = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
  useGrouping: "always",
});
const euro2 = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: "always",
});

export const fmtNumber = (value: number) => number1.format(value);
export const fmtInt = (value: number) => number0.format(value);
export const fmtKm = (value: number) => number1.format(value);
export const fmtKg = (value: number) => number0.format(value);
export const fmtDec2 = (value: number) => number2.format(value);
export const fmtEuro = (value: number) => euro.format(value);
export const fmtEuro2 = (value: number) => euro2.format(value);
/** Coste por kg: tres decimales, si no 0,043 € y 0,070 € se leerían como 0,04 € y 0,07 €. */
export const fmtEuroPerKg = (value: number) =>
  `${value.toLocaleString("es-ES", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} €`;
export const fmtPct = (ratio: number, digits = 0) =>
  `${(ratio * 100).toLocaleString("es-ES", { minimumFractionDigits: digits, maximumFractionDigits: digits })} %`;

export function fmtClock(minutes: number): string {
  const total = Math.round(minutes);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function fmtDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "2026-11-23" → "lunes 23 nov" sin pasar por la zona horaria del navegador. */
export function fmtDay(iso: string, withWeekday = true): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  const day = `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
  return withWeekday ? `${WEEKDAYS[date.getUTCDay()]} ${day}` : day;
}

const FILL_STOPS = [0, 25, 50, 75, 100] as const;

export function fillColor(pct: number | null | undefined): string {
  if (pct === null || pct === undefined) return tokens.color.neutral["300"];
  if (pct >= 100) return tokens.color.fill.overflow;
  const stop = FILL_STOPS.reduce((best, s) => (pct >= s ? s : best), 0);
  return tokens.color.fill[String(stop) as `${(typeof FILL_STOPS)[number]}`];
}

export function tripColor(index: number): string {
  const palette = Object.values(tokens.color.trip);
  return palette[(index - 1) % palette.length] ?? tokens.color.brand.primary;
}

export const WASTE_LABEL = { TEX: "Textil", ACE: "Aceite" } as const;
export const SCENARIO_LABEL = { S1: "Con sensores", S2: "Sin sensores" } as const;

/**
 * kg tal como se muestran: cada parada redondeada al kg, el viaje como suma de sus paradas y el día como
 * suma de sus viajes. Así 1.369 + 830 suma lo que dice el indicador del día.
 */
export const stopKg = (stop: Stop) => Math.round(stop.expected_kg);
export const tripKg = (trip: Trip) => trip.stops.reduce((sum, s) => sum + stopKg(s), 0);
export const planKg = (plan: DailyPlan) => plan.trips.reduce((sum, t) => sum + tripKg(t), 0);
/** Coste del día como suma de sus dos partes ya redondeadas al céntimo. */
export const planCost = (plan: DailyPlan) =>
  Math.round((plan.kpis.route_cost_eur + plan.kpis.driver_cost_eur) * 100) / 100;
