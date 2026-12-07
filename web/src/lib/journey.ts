import type { DailyPlan } from "../contracts/types";

export type LatLng = [number, number];

export type Leg = {
  kind: "drive" | "service" | "unload";
  trip: number;
  t0: number;
  t1: number;
  from: LatLng;
  to: LatLng;
  stopId?: string;
};

/**
 * Tramos de la jornada en minutos desde las 00:00, reconstruidos del plan publicado: conducir hasta cada
 * parada, vaciarla, volver y descargar. Usa las horas del plan, así el camión del mapa coincide con la
 * hoja de ruta minuto a minuto.
 */
export function buildLegs(plan: DailyPlan, coords: Map<string, LatLng>, depot: LatLng): Leg[] {
  const service = plan.context?.service_min ?? 0;
  const unload = plan.context?.unload_min ?? 0;
  const legs: Leg[] = [];
  for (const trip of plan.trips) {
    let clock = trip.start_min;
    let position = depot;
    for (const stop of trip.stops) {
      const here = coords.get(stop.container_id);
      if (!here) continue;
      legs.push({
        kind: "drive",
        trip: trip.index,
        t0: clock,
        t1: stop.arrival_min,
        from: position,
        to: here,
      });
      legs.push({
        kind: "service",
        trip: trip.index,
        t0: stop.arrival_min,
        t1: stop.arrival_min + service,
        from: here,
        to: here,
        stopId: stop.container_id,
      });
      clock = stop.arrival_min + service;
      position = here;
    }
    const back = trip.end_min - unload;
    legs.push({ kind: "drive", trip: trip.index, t0: clock, t1: back, from: position, to: depot });
    legs.push({ kind: "unload", trip: trip.index, t0: back, t1: trip.end_min, from: depot, to: depot });
  }
  return legs;
}

export type Moment = { position: LatLng; leg: Leg | null };

export function momentAt(legs: Leg[], minute: number, depot: LatLng): Moment {
  const leg = legs.find((l) => minute >= l.t0 && minute < l.t1) ?? null;
  if (!leg) return { position: depot, leg: null };
  if (leg.kind !== "drive" || leg.t1 <= leg.t0) return { position: leg.to, leg };
  const f = (minute - leg.t0) / (leg.t1 - leg.t0);
  return {
    position: [leg.from[0] + (leg.to[0] - leg.from[0]) * f, leg.from[1] + (leg.to[1] - leg.from[1]) * f],
    leg,
  };
}

/** Contenedores ya vaciados (o vaciándose) a esa hora. */
export function collectedBy(legs: Leg[], minute: number): Set<string> {
  return new Set(
    legs.filter((l) => l.kind === "service" && l.t0 <= minute && l.stopId).map((l) => l.stopId ?? ""),
  );
}
