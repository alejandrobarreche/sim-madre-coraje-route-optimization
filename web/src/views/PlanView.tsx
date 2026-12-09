import { useCallback, useEffect, useMemo, useState } from "react";
import { DayTimeline } from "../components/DayTimeline";
import { Kpis } from "../components/Kpis";
import { Legend } from "../components/Legend";
import { MapView } from "../components/MapView";
import { Segmented } from "../components/Segmented";
import { StopTable } from "../components/StopTable";
import { UrgencyList } from "../components/UrgencyList";
import type { ContainerState, DailyPlan, Network, ScenarioResult } from "../contracts/types";
import { fmtClock, fmtDay, fmtInt, fmtKg, planKg, SCENARIO_LABEL, WASTE_LABEL } from "../lib/format";
import { buildLegs, collectedBy, type LatLng, momentAt } from "../lib/journey";
import { type Route, toHash } from "../lib/route";

const SATURATED = 99.95;

/** La frase bajo el título: lo que hoy más importa, calculado del plan, nunca tecleado. */
export function finding(plan: DailyPlan, containers: ContainerState[]): string {
  const full = containers.filter((c) => (c.fill_pct ?? 0) >= SATURATED).length;
  const capacity = plan.context?.vehicle_capacity_kg ?? 0;
  const parts: string[] = [];
  if (full)
    parts.push(
      `${fmtInt(full)} ${full === 1 ? "contenedor ya estaba lleno" : "contenedores ya estaban llenos"} a las 06:00`,
    );
  if (plan.trips.length > 1 && capacity)
    parts.push(
      `${fmtKg(planKg(plan))} kg no caben en un viaje de ${fmtKg(capacity)} kg: ${plan.trips.length} viajes`,
    );
  if (plan.postponed.length) parts.push(`${plan.postponed.length} aplazados porque no caben hoy`);
  if (plan.kpis.end_min != null) parts.push(`vuelta a la base a las ${fmtClock(plan.kpis.end_min)}`);
  return parts.join(" · ");
}

export function ScenarioControls({
  route,
  navigate,
}: {
  route: Route;
  navigate: (r: Partial<Route>) => void;
}) {
  return (
    <>
      <Segmented
        label="Escenario"
        value={route.scenario}
        onChange={(scenario) => navigate({ scenario })}
        options={[
          { value: "S1", label: SCENARIO_LABEL.S1 },
          { value: "S2", label: SCENARIO_LABEL.S2 },
        ]}
      />
      <Segmented
        label="Residuo"
        value={route.waste}
        onChange={(waste) => navigate({ waste })}
        options={[
          { value: "TEX", label: WASTE_LABEL.TEX },
          { value: "ACE", label: WASTE_LABEL.ACE },
        ]}
      />
    </>
  );
}

export function PendingScenario({ route }: { route: Route }) {
  return (
    <p className="notice">
      {route.scenario === "S2"
        ? "El escenario sin sensores se publica con el modelo de estimación del histórico (tareas #14 a #17). Mientras tanto, el mapa muestra la red sin niveles."
        : "Este plan aún no está generado: ejecuta `make all`."}
    </p>
  );
}

export function PlanView(props: {
  route: Route;
  navigate: (r: Partial<Route>) => void;
  network: Network;
  result: ScenarioResult | null;
  date: string;
}) {
  const { route, navigate, network, result } = props;
  const plan = result?.plan ?? null;
  const containers = useMemo(
    () => result?.containers ?? network.containers.filter((c) => c.waste === route.waste),
    [result, network, route.waste],
  );
  const byId = useMemo(() => new Map(containers.map((c) => [c.id, c])), [containers]);
  const depot = useMemo<LatLng>(() => [network.depot.lat, network.depot.lon], [network]);
  const centro = useMemo(
    () => network.containers.filter((c) => c.restricted).map((c) => [c.lat, c.lon] as LatLng),
    [network],
  );
  const legs = useMemo(
    () =>
      plan ? buildLegs(plan, new Map(containers.map((c) => [c.id, [c.lat, c.lon] as LatLng])), depot) : [],
    [plan, containers, depot],
  );
  const start = plan?.context?.shift_start_min ?? 480;
  const [minute, setMinute] = useState(start);
  // biome-ignore lint/correctness/useExhaustiveDependencies: al cambiar de plan la jornada vuelve a las 08:00
  useEffect(() => setMinute(start), [plan]);
  const onMinute = useCallback((m: number) => setMinute(m), []);
  const moment = momentAt(legs, minute, depot);
  const collected = useMemo(() => collectedBy(legs, minute), [legs, minute]);
  const rows = plan ? plan.trips.reduce((n, t) => n + t.stops.length + 1, 0) : 6;
  const vehicle =
    plan?.context?.vehicle ?? (route.waste === "TEX" ? "Camión de textil" : "Furgoneta de aceite");

  return (
    <>
      <section className="title-row">
        <div className="title-text">
          <h1>
            Plan del {fmtDay(props.date)} · {WASTE_LABEL[route.waste]}
          </h1>
          <p className="finding">
            {plan ? finding(plan, containers) : `${vehicle} · ${SCENARIO_LABEL[route.scenario]}`}
          </p>
        </div>
        <div className="title-actions">
          <ScenarioControls route={route} navigate={navigate} />
          <a className="button primary" href={toHash({ ...route, view: "conductor" })}>
            Abrir la hoja del conductor
          </a>
        </div>
      </section>
      {!plan && <PendingScenario route={route} />}

      <div className="grid-plan">
        <section className="card map-card" aria-labelledby="map-title">
          <header className="card-head">
            <h2 id="map-title">
              {vehicle} · {SCENARIO_LABEL[route.scenario].toLowerCase()}
            </h2>
            <Legend plan={plan} />
          </header>
          <MapView
            depot={network.depot}
            containers={containers}
            centro={centro}
            plan={plan}
            truck={plan && moment.leg ? moment.position : null}
            collected={collected}
          />
        </section>
        <div className="stack">
          <section className="card" aria-labelledby="kpi-title">
            <header className="card-head">
              <h2 id="kpi-title">Indicadores del día</h2>
            </header>
            <Kpis plan={plan} />
          </section>
          <section className="card grow" aria-labelledby="day-title">
            <header className="card-head">
              <h2 id="day-title">Jornada</h2>
              <span className="faint">
                {fmtClock(plan?.context?.shift_start_min ?? 480)}–
                {fmtClock(plan?.context?.shift_end_min ?? 900)}
              </span>
            </header>
            {plan ? (
              <DayTimeline plan={plan} legs={legs} minute={minute} current={moment.leg} onMinute={onMinute} />
            ) : (
              <p className="empty">Sin plan para este escenario todavía.</p>
            )}
          </section>
        </div>
      </div>

      <div className="grid-two">
        <section className="card" aria-labelledby="stops-title">
          <header className="card-head">
            <h2 id="stops-title">Paradas</h2>
            <span className="faint">
              {plan ? `${plan.kpis.n_containers} contenedores en ${plan.trips.length} viajes` : "—"}
            </span>
          </header>
          {plan ? (
            <StopTable
              plan={plan}
              byId={byId}
              collected={collected}
              current={moment.leg?.kind === "service" ? moment.leg.stopId : undefined}
            />
          ) : (
            <p className="empty">Las paradas aparecen cuando el escenario tiene plan.</p>
          )}
          {plan && plan.postponed.length > 0 && (
            <p className="postponed">
              <strong>Aplazados:</strong> {plan.postponed.join(", ")}
            </p>
          )}
        </section>
        <section className="card" aria-labelledby="urgency-title">
          <header className="card-head">
            <h2 id="urgency-title">Urgencia</h2>
            <span className="faint">P(desborde antes de la siguiente ruta)</span>
          </header>
          <UrgencyList containers={containers} plan={plan} rows={rows} />
        </section>
      </div>
    </>
  );
}
