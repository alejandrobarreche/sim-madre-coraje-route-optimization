// Generado desde src/contracts/schema.json (contratos Pydantic) con pnpm contracts. No editar.

export type Id = string;
export type Name = string;
export type Lat = number;
export type Lon = number;
export type Id1 = string;
export type Waste = "TEX" | "ACE";
export type Barrio = string;
export type LocationType = string;
export type Lat1 = number;
export type Lon1 = number;
export type CapacityKg = number;
export type Restricted = boolean;
export type CurrentSector = string;
/**
 * Nivel medido (S1) o estimado (S2) a las 06:00
 */
export type FillPct = number | null;
export type FillPctLow = number | null;
export type FillPctHigh = number | null;
export type FillSource = "measured" | "estimated" | "unknown";
export type OverflowProb = number | null;
export type Selected = boolean;
export type Postponed = boolean;
export type Containers = ContainerState[];
export type Scenario = "S1" | "S2";
export type Waste1 = "TEX" | "ACE";
export type Date = string;
export type Index = number;
export type Order = number;
export type ContainerId = string;
export type Barrio1 = string;
/**
 * Minutos desde las 00:00
 */
export type ArrivalMin = number;
export type ExpectedKg = number;
export type Stops = Stop[];
export type Km = number;
export type LoadKg = number;
export type StartMin = number;
/**
 * Fin de la descarga en la base
 */
export type EndMin = number;
export type Trips = Trip[];
/**
 * Seleccionados que no caben: los menos urgentes
 */
export type Postponed1 = string[];
export type NContainers = number;
export type Kg = number;
export type Km1 = number;
export type EndMin1 = number | null;
export type CostEur = number;
export type RouteCostEur = number;
export type DriverCostEur = number;
export type ExpectedOverflows = number;
export type Solver = string;
export type ParamsHash = string;
export type Vehicle = string;
export type VehicleCapacityKg = number;
export type ServiceMin = number;
export type UnloadMin = number;
export type ShiftStartMin = number;
export type ShiftEndMin = number;
/**
 * Hora límite para empezar a vaciar en Centro (S-07)
 */
export type RestrictedEndMin = number;
export type ReadingTime = string;
export type NextOpportunity = string;
export type Containers1 = ContainerState[];

export interface MadreCorajeContracts {
  Network?: Network;
  ScenarioResult?: ScenarioResult;
  DailyPlan?: DailyPlan;
  [k: string]: unknown;
}
/**
 * This interface was referenced by `MadreCorajeContracts`'s JSON-Schema
 * via the `definition` "Network".
 */
export interface Network {
  depot: Depot;
  containers: Containers;
}
/**
 * This interface was referenced by `MadreCorajeContracts`'s JSON-Schema
 * via the `definition` "Depot".
 */
export interface Depot {
  id: Id;
  name: Name;
  lat: Lat;
  lon: Lon;
}
/**
 * This interface was referenced by `MadreCorajeContracts`'s JSON-Schema
 * via the `definition` "ContainerState".
 */
export interface ContainerState {
  id: Id1;
  waste: Waste;
  barrio: Barrio;
  location_type: LocationType;
  lat: Lat1;
  lon: Lon1;
  capacity_kg: CapacityKg;
  restricted: Restricted;
  current_sector: CurrentSector;
  fill_pct: FillPct;
  fill_pct_low: FillPctLow;
  fill_pct_high: FillPctHigh;
  fill_source: FillSource;
  overflow_prob: OverflowProb;
  selected: Selected;
  postponed: Postponed;
}
/**
 * This interface was referenced by `MadreCorajeContracts`'s JSON-Schema
 * via the `definition` "ScenarioResult".
 */
export interface ScenarioResult {
  plan: DailyPlan | null;
  containers: Containers1;
}
/**
 * This interface was referenced by `MadreCorajeContracts`'s JSON-Schema
 * via the `definition` "DailyPlan".
 */
export interface DailyPlan {
  scenario: Scenario;
  waste: Waste1;
  date: Date;
  trips: Trips;
  postponed: Postponed1;
  kpis: Kpis;
  solver: Solver;
  params_hash: ParamsHash;
  context: PlanContext | null;
}
/**
 * This interface was referenced by `MadreCorajeContracts`'s JSON-Schema
 * via the `definition` "Trip".
 */
export interface Trip {
  index: Index;
  stops: Stops;
  km: Km;
  load_kg: LoadKg;
  start_min: StartMin;
  end_min: EndMin;
}
/**
 * This interface was referenced by `MadreCorajeContracts`'s JSON-Schema
 * via the `definition` "Stop".
 */
export interface Stop {
  order: Order;
  container_id: ContainerId;
  barrio: Barrio1;
  arrival_min: ArrivalMin;
  expected_kg: ExpectedKg;
}
/**
 * This interface was referenced by `MadreCorajeContracts`'s JSON-Schema
 * via the `definition` "Kpis".
 */
export interface Kpis {
  n_containers: NContainers;
  kg: Kg;
  km: Km1;
  end_min: EndMin1;
  cost_eur: CostEur;
  route_cost_eur: RouteCostEur;
  driver_cost_eur: DriverCostEur;
  expected_overflows: ExpectedOverflows;
}
/**
 * Lo que el front necesita para dibujar la jornada y la hoja de ruta sin leer params.yaml.
 *
 * This interface was referenced by `MadreCorajeContracts`'s JSON-Schema
 * via the `definition` "PlanContext".
 */
export interface PlanContext {
  vehicle: Vehicle;
  vehicle_capacity_kg: VehicleCapacityKg;
  service_min: ServiceMin;
  unload_min: UnloadMin;
  shift_start_min: ShiftStartMin;
  shift_end_min: ShiftEndMin;
  restricted_end_min: RestrictedEndMin;
  reading_time: ReadingTime;
  next_opportunity: NextOpportunity;
}
