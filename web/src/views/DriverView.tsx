import type { ContainerState, ScenarioResult } from "../contracts/types";
import { fmtClock, fmtDay, fmtDuration, fmtKg, stopKg, tripColor, tripKg } from "../lib/format";
import type { Route } from "../lib/route";
import { routeSheetCsv } from "../lib/routeSheet";
import { PendingScenario } from "./PlanView";

function downloadCsv(result: ScenarioResult) {
  const plan = result.plan;
  if (!plan) return;
  const blob = new Blob([`﻿${routeSheetCsv(plan)}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {
    href: url,
    download: `hoja_ruta_${plan.scenario}_${plan.waste}_${plan.date}.csv`,
  });
  link.click();
  URL.revokeObjectURL(url);
}

const directions = (c: ContainerState) =>
  `https://www.google.com/maps/dir/?api=1&destination=${c.lat.toFixed(5)},${c.lon.toFixed(5)}`;

/** Lo que ve el conductor por la mañana: la hoja de ruta, en el orden del día, legible en el móvil. */
export function DriverView(props: { route: Route; result: ScenarioResult | null; date: string }) {
  const { result } = props;
  const plan = result?.plan ?? null;
  const byId = new Map((result?.containers ?? []).map((c) => [c.id, c]));
  const ctx = plan?.context;
  // hojas generadas por la etapa route_sheets (results/exports/hojas_ruta), servidas en ./data
  const sheet = plan ? `./data/exports/hojas_ruta/hoja_ruta_${plan.scenario}_${plan.waste}` : "";
  const restrictedEnd = ctx?.restricted_end_min ?? 660;
  const centroStops =
    plan?.trips.flatMap((t) => t.stops.filter((s) => byId.get(s.container_id)?.restricted)) ?? [];

  return (
    <div className="driver">
      <section className="title-row">
        <h1>Hoja de ruta del {fmtDay(props.date)}</h1>
      </section>
      {!plan && <PendingScenario />}

      {plan && (
        <>
          <div className="driver-actions no-print">
            <a className="button primary" href={`${sheet}.pdf`} download>
              Descargar PDF
            </a>
            <a className="button secondary" href={`${sheet}.xlsx`} download>
              Descargar Excel
            </a>
            <button type="button" className="button secondary" onClick={() => result && downloadCsv(result)}>
              Descargar CSV
            </button>
            <button type="button" className="button secondary" onClick={() => window.print()}>
              Imprimir
            </button>
          </div>
          {centroStops.length > 0 && (
            <p className="notice">
              Centro, calles peatonales: empieza a vaciar antes de las {fmtClock(restrictedEnd)}.{" "}
              {centroStops.map((s) => `${s.container_id} a las ${fmtClock(s.arrival_min)}`).join(" · ")}
            </p>
          )}
          {plan.trips.map((trip) => (
            <section key={trip.index} className="card trip" aria-labelledby={`trip-${trip.index}`}>
              <header className="trip-head">
                <h2 id={`trip-${trip.index}`}>
                  <span className="dot" style={{ background: tripColor(trip.index) }} />
                  Viaje {trip.index}
                </h2>
                <span className="muted num">
                  Sale a las {fmtClock(trip.start_min)} · {fmtKg(tripKg(trip))} kg
                </span>
              </header>
              <ol className="trip-stops">
                {trip.stops.map((stop) => {
                  const c = byId.get(stop.container_id);
                  return (
                    <li key={stop.container_id}>
                      <span className="order num" style={{ borderColor: tripColor(trip.index) }}>
                        {stop.order}
                      </span>
                      <span className="what">
                        <span className="id">{stop.container_id}</span>
                        <span className="sub">{stop.barrio}</span>
                        <span className="tags">
                          {c?.restricted && (
                            <span className="tag">Centro antes de las {fmtClock(restrictedEnd)}</span>
                          )}
                          {(c?.fill_pct ?? 0) >= 99.95 && (
                            <span className="tag negative">Lleno a las 06:00</span>
                          )}
                        </span>
                      </span>
                      <span className="when">
                        <span className="num eta">{fmtClock(stop.arrival_min)}</span>
                        <span className="num sub">{fmtKg(stopKg(stop))} kg</span>
                      </span>
                      {c && (
                        <a
                          className="button secondary directions no-print"
                          href={directions(c)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Cómo llegar <span aria-hidden="true">↗</span>
                          <span className="sr-only"> (abre el mapa en otra pestaña)</span>
                        </a>
                      )}
                    </li>
                  );
                })}
              </ol>
              <p className="trip-foot">
                Vuelta a la base y descarga ({fmtDuration(ctx?.unload_min ?? 0)}) · termina a las{" "}
                <strong className="num">{fmtClock(trip.end_min)}</strong>
              </p>
            </section>
          ))}
          {plan.postponed.length > 0 && (
            <p className="postponed">Aplazados para la siguiente ruta: {plan.postponed.join(", ")}</p>
          )}
        </>
      )}
    </div>
  );
}
