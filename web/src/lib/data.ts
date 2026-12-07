import type { DailyPlan, Network, Scenario, ScenarioResult, Waste } from "../contracts/types";

export type Source = "live" | "static";

async function getJson<T>(url: string, timeoutMs = 2500): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return (await response.json()) as T;
}

async function withFallback<T>(api: string, file: string): Promise<{ data: T; source: Source }> {
  try {
    return { data: await getJson<T>(`/api/${api}`), source: "live" };
  } catch {
    return { data: await getJson<T>(`./data/${file}`), source: "static" };
  }
}

export const loadNetwork = () => withFallback<Network>("network", "network.json");

export async function loadPlan(scenario: Scenario, waste: Waste): Promise<DailyPlan | null> {
  try {
    return (await withFallback<DailyPlan>(`plans/${scenario}/${waste}`, `plans/${scenario}_${waste}.json`))
      .data;
  } catch {
    return null;
  }
}

export async function loadScenario(scenario: Scenario, waste: Waste): Promise<ScenarioResult | null> {
  try {
    const file = `scenarios/${scenario}_${waste}.json`;
    return (await withFallback<ScenarioResult>(`scenarios/${scenario}/${waste}`, file)).data;
  } catch {
    return null;
  }
}

/** Cifras de results/metrics.json que usa el front; cada bloque falta hasta que su etapa existe. */
export type WasteDiagnosis = {
  visits: number;
  route_days: number;
  overflow_visits: number;
  near_empty_visits: number;
  overflow_rate: number;
  near_empty_rate: number;
  kg_estimated: number;
};
export type WasteFixedRoutes = {
  route_days: number;
  km: number;
  km_per_day: number;
  cost_eur: number;
  overflow_cost_eur: number;
  cost_per_kg_eur: number;
  cost_per_kg_with_overflows_eur: number;
};
export type Metrics = {
  diagnosis?: { year: number; by_waste: Record<Waste, WasteDiagnosis> };
  fixed_routes?: { year: number } & Record<Waste, WasteFixedRoutes>;
};

export async function loadMetrics(): Promise<Metrics | null> {
  try {
    return (await withFallback<Metrics>("metrics", "metrics.json")).data;
  } catch {
    return null;
  }
}
