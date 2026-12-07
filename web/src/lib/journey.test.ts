import { describe, expect, it } from "vitest";
import type { DailyPlan } from "../contracts/types";
import { buildLegs, collectedBy, type LatLng, momentAt } from "./journey";
import { parseHash, toHash } from "./route";

const depot: LatLng = [0, 0];
const coords = new Map<string, LatLng>([
  ["A", [0, 10]],
  ["B", [10, 10]],
]);
const plan = {
  trips: [
    {
      index: 1,
      start_min: 480,
      end_min: 560,
      km: 0,
      load_kg: 0,
      stops: [
        { order: 1, container_id: "A", barrio: "x", arrival_min: 500, expected_kg: 1 },
        { order: 2, container_id: "B", barrio: "x", arrival_min: 516, expected_kg: 1 },
      ],
    },
  ],
  context: { service_min: 6, unload_min: 20 },
} as unknown as DailyPlan;

describe("jornada", () => {
  const legs = buildLegs(plan, coords, depot);

  it("encadena conducir, vaciar, volver y descargar con las horas del plan", () => {
    expect(legs.map((l) => l.kind)).toEqual(["drive", "service", "drive", "service", "drive", "unload"]);
    expect(legs.at(-1)?.t1).toBe(560);
    expect(legs[3]?.t0).toBe(516);
    expect(legs[4]?.t0).toBe(522);
  });

  it("sitúa el camión a mitad de tramo y en la parada mientras vacía", () => {
    expect(momentAt(legs, 490, depot).position).toEqual([0, 5]);
    expect(momentAt(legs, 503, depot).position).toEqual([0, 10]);
    expect(momentAt(legs, 600, depot).position).toEqual(depot);
  });

  it("marca como recogidos solo los que ya ha empezado a vaciar", () => {
    expect([...collectedBy(legs, 499)]).toEqual([]);
    expect([...collectedBy(legs, 500)]).toEqual(["A"]);
    expect([...collectedBy(legs, 560)]).toEqual(["A", "B"]);
  });
});

describe("ruta de la URL", () => {
  it("ida y vuelta, con valores por defecto seguros", () => {
    expect(parseHash(toHash({ view: "conductor", scenario: "S2", waste: "ACE" }))).toEqual({
      view: "conductor",
      scenario: "S2",
      waste: "ACE",
    });
    expect(parseHash("#/nada?s=X")).toEqual({ view: "plan", scenario: "S1", waste: "TEX" });
  });
});
