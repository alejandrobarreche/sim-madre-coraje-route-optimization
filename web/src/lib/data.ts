import type { DailyPlan, Network, Scenario, Waste } from "../contracts/types";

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
