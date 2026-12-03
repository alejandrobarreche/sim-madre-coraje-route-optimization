import type { DailyPlan } from "../contracts/types";
import { fmtClock, fmtNumber, tripColor } from "../lib/format";
import { routeSheetCsv } from "../lib/routeSheet";

function download(plan: DailyPlan) {
  const blob = new Blob([`﻿${routeSheetCsv(plan)}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {
    href: url,
    download: `hoja_ruta_${plan.scenario}_${plan.waste}_${plan.date}.csv`,
  });
  link.click();
  URL.revokeObjectURL(url);
}

export function RouteSheet({ plan }: { plan: DailyPlan | null }) {
  if (!plan) return null;
  return (
    <section className="sheet" aria-label="Hoja de ruta">
      <header>
        <h2>Hoja de ruta</h2>
        <button type="button" className="primary" onClick={() => download(plan)}>
          Descargar CSV
        </button>
      </header>
      {plan.trips.map((trip) => (
        <table key={trip.index}>
          <caption style={{ borderColor: tripColor(trip.index) }}>
            Viaje {trip.index} · {fmtClock(trip.start_min)}–{fmtClock(trip.end_min)} ·{" "}
            {fmtNumber(trip.load_kg)} kg
          </caption>
          <thead>
            <tr>
              <th>#</th>
              <th>Contenedor</th>
              <th>Barrio</th>
              <th>Llegada</th>
              <th>Kg</th>
            </tr>
          </thead>
          <tbody>
            {trip.stops.map((s) => (
              <tr key={s.container_id}>
                <td>{s.order}</td>
                <td>{s.container_id}</td>
                <td>{s.barrio}</td>
                <td>{fmtClock(s.arrival_min)}</td>
                <td>{fmtNumber(s.expected_kg)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
      {plan.postponed.length > 0 && (
        <p className="postponed">
          <strong>Aplazados:</strong> {plan.postponed.join(", ")}
        </p>
      )}
    </section>
  );
}
