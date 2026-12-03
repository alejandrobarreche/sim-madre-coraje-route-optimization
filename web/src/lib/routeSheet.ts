import type { DailyPlan } from "../contracts/types";
import { fmtClock } from "./format";

const HEADER = ["viaje", "orden", "contenedor", "barrio", "hora_llegada", "kg_esperados"];

export function routeSheetRows(plan: DailyPlan): string[][] {
  return plan.trips.flatMap((trip) =>
    trip.stops.map((stop) => [
      String(trip.index),
      String(stop.order),
      stop.container_id,
      stop.barrio,
      fmtClock(stop.arrival_min),
      stop.expected_kg.toFixed(1),
    ]),
  );
}

export function routeSheetCsv(plan: DailyPlan): string {
  const quote = (cell: string) => (/[;"\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell);
  const lines = [HEADER, ...routeSheetRows(plan)].map((row) => row.map(quote).join(";"));
  const postponed = plan.postponed.length ? [`aplazados;${plan.postponed.join(", ")}`] : [];
  return [...lines, ...postponed].join("\n");
}
