import { tokens } from "../styles/tokens";

const number = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });
const euro = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

export const fmtNumber = (value: number) => number.format(value);
export const fmtEuro = (value: number) => euro.format(value);

export function fmtClock(minutes: number): string {
  const total = Math.round(minutes);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

const FILL_STOPS = [0, 25, 50, 75, 100] as const;

export function fillColor(pct: number | null): string {
  if (pct === null) return tokens.color.neutral["500"];
  if (pct >= 100) return tokens.color.fill.overflow;
  const stop = FILL_STOPS.reduce((best, s) => (pct >= s ? s : best), 0);
  return tokens.color.fill[String(stop) as `${(typeof FILL_STOPS)[number]}`];
}

export function tripColor(index: number): string {
  const palette = Object.values(tokens.color.trip);
  return palette[(index - 1) % palette.length] ?? tokens.color.brand.primary;
}
