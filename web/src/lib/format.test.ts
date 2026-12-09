import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { DailyPlan } from "../contracts/types";
import {
  contrastRatio,
  fmtClock,
  fmtKg,
  planCost,
  planKg,
  stopKg,
  tripColor,
  tripInk,
  tripKg,
} from "./format";

const plan = (name: string): DailyPlan =>
  JSON.parse(readFileSync(resolve(__dirname, `../../../results/plans/${name}.json`), "utf-8")) as DailyPlan;

describe("las cifras que se muestran suman", () => {
  for (const name of ["S1_TEX", "S1_ACE"]) {
    it(`${name}: paradas → viaje → día, y coste = km + conductor`, () => {
      const p = plan(name);
      for (const trip of p.trips) expect(tripKg(trip)).toBe(trip.stops.reduce((s, x) => s + stopKg(x), 0));
      expect(planKg(p)).toBe(p.trips.reduce((s, t) => s + tripKg(t), 0));
      expect(Math.abs(planKg(p) - p.kpis.kg)).toBeLessThanOrEqual(p.kpis.n_containers);
      expect(planCost(p)).toBeCloseTo(p.kpis.route_cost_eur + p.kpis.driver_cost_eur, 9);
      expect(planCost(p)).toBeCloseTo(p.kpis.cost_eur, 9);
    });
  }

  it("formatos españoles con separador de miles y reloj de 24 h", () => {
    expect(fmtKg(1400)).toBe("1.400");
    expect(fmtClock(664.9)).toBe("11:05");
  });
});

describe("las cifras de las paradas se leen sobre el color del viaje", () => {
  for (const index of [1, 2, 3, 4, 5, 6]) {
    it(`viaje ${index}: contraste ≥ 4,5:1 (WCAG AA)`, () => {
      expect(contrastRatio(tripInk(index), tripColor(index))).toBeGreaterThanOrEqual(4.5);
    });
  }
});
