import type { ContainerState, DailyPlan, Network, ScenarioResult, Waste } from "../contracts/types";
import { loadNetwork, loadScenario, type WasteDiagnosis, type WasteFixedRoutes } from "../lib/data";
import { planCost } from "../lib/format";

/** Bloques de results/metrics.json que lee la portada; cada uno falta hasta que su etapa existe. */
type Heterogeneity = {
  period_days: number;
  containers: number;
  kg_per_day_median: number;
  kg_per_day_ratio: number;
  days_to_fill_min: number;
  days_to_fill_max: number;
  fast_containers: number;
  slow_containers: number;
  fast_share_of_overflows: number;
  slow_share_of_near_empty: number;
};
type Diagnosis = WasteDiagnosis & { kg_recorded: number; missing_weight_visits: number; containers: number };
type FixedRoutes = WasteFixedRoutes & { route_cost_eur: number; driver_cost_eur: number; hours: number };

export type LandingMetrics = {
  data?: {
    containers: { total: number; by_waste: Record<Waste, number>; restricted: number; barrios: number };
    history: { visits: number; missing_weight_rate: number; overflow_rate: number };
  };
  diagnosis?: {
    year: number;
    by_waste: Record<Waste, Diagnosis>;
    heterogeneity: Record<Waste, Heterogeneity>;
  };
  fixed_routes?: { year: number } & Record<Waste, FixedRoutes>;
  plan_s1?: { policy_tau: number };
  plan_s2?: { policy_tau: Record<Waste, number> };
  estimation_s2?: { by_waste: Record<Waste, FillModel> };
  validation_s2?: {
    trained_until: string;
    by_waste: Record<Waste, Validation>;
  };
  economics?: Economics;
  partial_sensors?: {
    sensor_annual_cost_eur: number;
    optimal: { n_sensors: number; ids: string[]; net_saving_eur: number };
    top: SensorRank[];
  };
  sensitivity?: {
    relative_range: number;
    first_change: { all_sensors: FirstChange | null; any_sensor: FirstChange | null };
  };
};

/** Un año de recogida de una política, simulado con los depósitos reales y llevado a un año (S-23, S-25). */
export type PolicyYear = {
  operating_cost_eur: number;
  overflows: number;
  overflow_cost_eur: number;
  total_cost_eur: number;
  kg: number;
};

/** La comparación económica a un año (S-23 a S-26). */
export type Economics = {
  backtest_from: string;
  backtest_to: string;
  annual: {
    by_policy: Record<"fixed" | "S1" | "S2", Record<Waste, PolicyYear> & { total_cost_eur: number }>;
    sensor_annual_cost_eur: number;
    sensor_saving_eur: number;
    sensor_saving_per_sensor_eur: number;
    sensor_fee_per_sensor_eur: number;
    dynamic_saving_vs_fixed_eur: number;
    sensors_pay_off: boolean;
    break_even_install_cost_eur: number;
  };
};

/** Un contenedor del ranking de sensorización parcial: lo que ahorra su sensor al año (S-26). */
export type SensorRank = {
  rank: number;
  id: string;
  tipo: Waste;
  barrio: string;
  ubicacion: string;
  visits_without: number;
  visits_with: number;
  value_eur: number;
  net_eur: number;
};

/** El primer valor de un parámetro en el que cambia una decisión de la sensorización (S-27). */
export type FirstChange = { parameter: string; value: number; base: number; change_pct: number };

/** Lo que publica el modelo de llenado del escenario 2 (S-16, S-18) y que dibuja la portada. */
export type FillModel = {
  yearly_growth: number;
  school_break_factor: number;
  monthly_factor: Record<string, number>;
  location_factor: Record<string, number>;
  observations: { exact: number; censored: number; interval: number };
};

export type Validation = {
  mae_kg: number;
  mae_naive_kg: number;
  overflows: number;
  confusion: { anticipated: number; missed: number; false_alarms: number; quiet_ok: number };
};

export type LandingData = {
  network: Network;
  metrics: LandingMetrics | null;
  s1: Record<Waste, ScenarioResult | null>;
  s2: Record<Waste, ScenarioResult | null>;
};

async function loadLandingMetrics(): Promise<LandingMetrics | null> {
  for (const url of ["/api/metrics", "./data/metrics.json"]) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2500) });
      if (response.ok) return (await response.json()) as LandingMetrics;
    } catch {
      // siguiente fuente
    }
  }
  return null;
}

export async function loadLanding(): Promise<LandingData> {
  const [network, metrics, s1TEX, s1ACE, s2TEX, s2ACE] = await Promise.all([
    loadNetwork().then((r) => r.data),
    loadLandingMetrics(),
    loadScenario("S1", "TEX"),
    loadScenario("S1", "ACE"),
    loadScenario("S2", "TEX"),
    loadScenario("S2", "ACE"),
  ]);
  return {
    network,
    metrics,
    s1: { TEX: s1TEX, ACE: s1ACE },
    s2: { TEX: s2TEX?.plan ? s2TEX : null, ACE: s2ACE?.plan ? s2ACE : null },
  };
}

const cents = (v: number) => Math.round(v * 100) / 100;

export type DayCost = { route: number; overflow: number; total: number };

/** Coste medio de un día de rutas fijas: ruta y conductor más los desbordes observados, como en la app. */
export function fixedDayCost(m: LandingMetrics | null, waste: Waste): DayCost | null {
  const fixed = m?.fixed_routes?.[waste];
  if (!fixed) return null;
  const route = cents(fixed.cost_eur / fixed.route_days);
  const overflow = cents(fixed.overflow_cost_eur / fixed.route_days);
  return { route, overflow, total: cents(route + overflow) };
}

/** Coste del día planificado: ruta y conductor más los desbordes esperados al coste unitario del diagnóstico. */
export function planDayCost(m: LandingMetrics | null, plan: DailyPlan | null | undefined, waste: Waste) {
  const diag = m?.diagnosis?.by_waste[waste];
  const fixed = m?.fixed_routes?.[waste];
  if (!plan || !diag || !fixed || !diag.overflow_visits) return null;
  const unit = fixed.overflow_cost_eur / diag.overflow_visits;
  const route = planCost(plan);
  const overflow = cents(plan.kpis.expected_overflows * unit);
  return { route, overflow, total: cents(route + overflow) };
}

export type RiskClass = "mandatory" | "optional" | "wait";

/** Clase de la regla de selección (S-12): obligatorio si p ≥ τ, opcional si p ≥ 1 %, si no puede esperar. */
export function riskClass(c: ContainerState, tau: number): RiskClass {
  const p = c.overflow_prob ?? 0;
  if (p >= tau) return "mandatory";
  if (p >= 0.01) return "optional";
  return "wait";
}
