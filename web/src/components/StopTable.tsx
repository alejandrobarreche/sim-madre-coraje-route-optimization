import type { ContainerState, DailyPlan } from "../contracts/types";
import { fmtClock, fmtKg, stopKg, tripColor, tripKg } from "../lib/format";

/** Paradas por viaje, en el orden del conductor; resalta la parada que se está vaciando. */
export function StopTable(props: {
  plan: DailyPlan;
  byId: Map<string, ContainerState>;
  collected: Set<string>;
  current?: string;
}) {
  const { plan, byId, collected, current } = props;
  const restrictedEnd = plan.context?.restricted_end_min ?? 660;
  return (
    <table className="stops">
      <thead>
        <tr>
          <th scope="col" className="num">
            Orden
          </th>
          <th scope="col">Contenedor</th>
          <th scope="col" className="num">
            Llegada
          </th>
          <th scope="col" className="num">
            kg
          </th>
        </tr>
      </thead>
      {plan.trips.map((trip) => (
        <tbody key={trip.index}>
          <tr className="trip-row">
            <th colSpan={4} scope="colgroup">
              <span className="dot" style={{ background: tripColor(trip.index) }} />
              Viaje {trip.index}
              <span className="faint num">
                {" "}
                · sale {fmtClock(trip.start_min)} · vuelve {fmtClock(trip.end_min)} · {fmtKg(tripKg(trip))} kg
              </span>
            </th>
          </tr>
          {trip.stops.map((stop) => {
            const c = byId.get(stop.container_id);
            const late = c?.restricted && stop.arrival_min > restrictedEnd;
            return (
              <tr
                key={stop.container_id}
                className={collected.has(stop.container_id) ? "done" : undefined}
                aria-current={current === stop.container_id ? "step" : undefined}
              >
                <td className="num">{stop.order}</td>
                <td>
                  <span className="id">{stop.container_id}</span>
                  <span className="sub">
                    {stop.barrio}
                    {c?.restricted && <span className={`tag ${late ? "negative" : ""}`}>Centro</span>}
                    {(c?.fill_pct ?? 0) >= 99.95 && <span className="tag negative">Lleno a las 06:00</span>}
                  </span>
                </td>
                <td className="num">{fmtClock(stop.arrival_min)}</td>
                <td className="num">{fmtKg(stopKg(stop))}</td>
              </tr>
            );
          })}
        </tbody>
      ))}
    </table>
  );
}
