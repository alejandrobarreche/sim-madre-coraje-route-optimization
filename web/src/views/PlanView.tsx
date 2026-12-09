import { useCallback, useEffect, useMemo, useState } from "react";
import { DayTimeline } from "../components/DayTimeline";
import { Kpis } from "../components/Kpis";
import { Legend } from "../components/Legend";
import { MapView } from "../components/MapView";
import { StopTable } from "../components/StopTable";
import { UrgencyList } from "../components/UrgencyList";
import type { Network, ScenarioResult } from "../contracts/types";
import { fmtDay } from "../lib/format";
import { buildLegs, collectedBy, type LatLng, momentAt } from "../lib/journey";
import { type Route, toHash } from "../lib/route";

export function PendingScenario() {
  return (
    <p className="notice">
      Este plan aún no está generado: ejecuta <code>make all</code>.
    </p>
  );
}

export function PlanView(props: {
  route: Route;
  network: Network;
  result: ScenarioResult | null;
  date: string;
}) {
  const { route, network, result } = props;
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

  return (
    <>
      <section className="title-row">
        <h1>Ruta del {fmtDay(props.date)}</h1>
        <a className="button primary" href={toHash({ ...route, view: "conductor" })}>
          Abrir la hoja del conductor
        </a>
      </section>
      {!plan && <PendingScenario />}

      <div className="grid-plan">
        <section className="card map-card" aria-labelledby="map-title">
          <header className="card-head">
            <h2 id="map-title">Mapa</h2>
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
              <h2 id="kpi-title">Indicadores</h2>
            </header>
            <Kpis plan={plan} />
          </section>
          <section className="card grow" aria-labelledby="day-title">
            <header className="card-head">
              <h2 id="day-title">Jornada</h2>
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
          </header>
          <UrgencyList containers={containers} plan={plan} rows={rows} />
        </section>
      </div>
    </>
  );
}
