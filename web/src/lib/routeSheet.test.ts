import { describe, expect, it } from "vitest";
import type { DailyPlan } from "../contracts/types";
import { routeSheetCsv } from "./routeSheet";

const plan: DailyPlan = {
  scenario: "S1",
  waste: "ACE",
  date: "2026-11-23",
  solver: "test",
  params_hash: "x",
  context: null,
  postponed: ["ACE-009"],
  kpis: {
    n_containers: 1,
    kg: 80,
    km: 10,
    end_min: 560,
    cost_eur: 20,
    route_cost_eur: 2.6,
    driver_cost_eur: 17.4,
    expected_overflows: 0,
  },
  trips: [
    {
      index: 1,
      km: 10,
      load_kg: 80,
      start_min: 480,
      end_min: 560,
      stops: [{ order: 1, container_id: "ACE-001", barrio: "Centro", arrival_min: 500.4, expected_kg: 80 }],
    },
  ],
};

describe("routeSheetCsv", () => {
  it("incluye orden, contenedor, barrio, hora y kg, y lista los aplazados", () => {
    const lines = routeSheetCsv(plan).split("\n");
    expect(lines[0]).toBe("viaje;orden;contenedor;barrio;hora_llegada;kg_esperados");
    expect(lines[1]).toBe("1;1;ACE-001;Centro;08:20;80.0");
    expect(lines.at(-1)).toBe("aplazados;ACE-009");
  });
});
