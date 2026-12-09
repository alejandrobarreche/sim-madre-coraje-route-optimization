import { useState } from "react";
import type { ContainerState, DailyPlan } from "../contracts/types";
import { fillColor, fmtPct, tripColor } from "../lib/format";

/** Contenedores ordenados por P(desborde antes de la siguiente ruta): el orden en que se aplazarían. */
export function UrgencyList(props: { containers: ContainerState[]; plan: DailyPlan | null; rows: number }) {
  const [all, setAll] = useState(false);
  const tripOf = new Map<string, number>();
  for (const trip of props.plan?.trips ?? [])
    for (const s of trip.stops) tripOf.set(s.container_id, trip.index);
  const ranked = [...props.containers].sort(
    (a, b) => (b.overflow_prob ?? -1) - (a.overflow_prob ?? -1) || (b.fill_pct ?? -1) - (a.fill_pct ?? -1),
  );
  const shown = all ? ranked : ranked.slice(0, props.rows);
  return (
    <>
      <ul className="urgency">
        <li className="urgency-head" aria-hidden>
          <span>Contenedor</span>
          <span>Llenado 06:00</span>
          <span>Riesgo</span>
          <span className="state">Hoy</span>
        </li>
        {shown.map((c) => {
          const trip = tripOf.get(c.id);
          const fill = c.fill_pct;
          return (
            <li key={c.id}>
              <span className="who">
                <span className="id">{c.id}</span>
                <span className="sub">
                  {c.barrio} · {c.location_type}
                </span>
              </span>
              <span className="fill">
                <span className="num">{fill == null ? "—" : `${Math.round(fill)} %`}</span>
                <span className="bar" aria-hidden>
                  <span style={{ width: `${Math.min(fill ?? 0, 100)}%`, background: fillColor(fill) }} />
                </span>
              </span>
              <span className="num risk">{c.overflow_prob == null ? "—" : fmtPct(c.overflow_prob)}</span>
              <span className="state">
                {trip !== undefined ? (
                  <span className="pill">
                    <span className="dot" style={{ background: tripColor(trip) }} />
                    Viaje {trip}
                  </span>
                ) : c.postponed ? (
                  <span className="pill negative">Aplazado</span>
                ) : (
                  <span className="faint">Puede esperar</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {ranked.length > props.rows && (
        <button type="button" className="button ghost small urgency-more" onClick={() => setAll((v) => !v)}>
          {all ? "Ver solo los más urgentes" : `Ver los ${ranked.length}`}
        </button>
      )}
    </>
  );
}
