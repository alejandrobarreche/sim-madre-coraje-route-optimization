import type { ContainerState, DailyPlan, Waste } from "../../contracts/types";
import {
  fmtClock,
  fmtDec2,
  fmtDuration,
  fmtEuro2,
  fmtInt,
  fmtKg,
  fmtKm,
  planCost,
  planKg,
  stopKg,
  tripKg,
} from "../../lib/format";
import type { Leg } from "../../lib/journey";
import { palette } from "../palette";
import { WasteToggle } from "../ui";

type Step = { time: string; title: string; text: string };

/** Los tres momentos de la jornada que cuenta la escena mientras avanza el reloj. */
function steps(plan: DailyPlan | null, containers: ContainerState[]): Step[] {
  if (!plan || !plan.trips.length) return [];
  const restricted = new Set(containers.filter((c) => c.restricted).map((c) => c.id));
  const all = plan.trips.flatMap((t) => t.stops);
  const centro = all.filter((s) => restricted.has(s.container_id));
  const barrios = (stops: DailyPlan["trips"][number]["stops"]) => [...new Set(stops.map((s) => s.barrio))];
  const first = plan.trips[0];
  const last = plan.trips[plan.trips.length - 1];
  const out: Step[] = [];
  if (first) {
    const b = barrios(first.stops);
    out.push({
      time: fmtClock(first.start_min),
      title: "Sale de Guadalcacín",
      text: `Viaje 1: ${first.stops.length} paradas por ${b.slice(0, 3).join(", ")}${b.length > 3 ? " y más" : ""}. Vuelve con ${fmtKg(tripKg(first))} kg.`,
    });
  }
  const second = plan.trips[1];
  if (second) {
    out.push({
      time: fmtClock(second.start_min),
      title: "Descarga y vuelve a salir",
      text: `Viaje 2: ${second.stops.length} ${second.stops.length === 1 ? "parada" : "paradas"}, ${fmtKg(tripKg(second))} kg. ${
        centro.length
          ? `Los ${centro.length} de Centro, antes de las 11:00: el último a las ${fmtClock(Math.max(...centro.map((s) => s.arrival_min)))}.`
          : "Hoy no entra ningún contenedor de Centro en la ruta."
      }`,
    });
  }
  if (last) {
    out.push({
      time: fmtClock(last.end_min),
      title: "De vuelta y descargado",
      text: `${plan.kpis.n_containers} contenedores, ${fmtKg(planKg(plan))} kg y ${fmtKm(plan.kpis.km)} km por ${fmtEuro2(planCost(plan))}. Quedan ${fmtDuration((plan.context?.shift_end_min ?? 900) - last.end_min)} de jornada.`,
    });
  }
  return out;
}

function describe(leg: Leg | null, minute: number, end: number | null): string {
  if (minute <= 480) return "En la base de Guadalcacín, a punto de salir";
  if (!leg) return end !== null && minute >= end ? "Jornada terminada y descargada" : "En la base";
  if (leg.kind === "service") return `Vaciando ${leg.stopId ?? ""}, viaje ${leg.trip}`;
  if (leg.kind === "unload") return `Descargando en la base, viaje ${leg.trip}`;
  return `Conduciendo, viaje ${leg.trip}`;
}

export function RouteScene(props: {
  plan: DailyPlan | null;
  waste: Waste;
  onWaste: (w: Waste) => void;
  minute: number;
  onMinute: (m: number) => void;
  leg: Leg | null;
  collected: Set<string>;
  containers: ContainerState[];
}) {
  const { plan, waste, minute, leg, collected } = props;
  const story = steps(plan, props.containers);
  const k = plan?.kpis;
  const end = k?.end_min ?? null;
  const kgSoFar = plan
    ? plan.trips
        .flatMap((t) => t.stops)
        .reduce((sum, s) => sum + (collected.has(s.container_id) ? stopKg(s) : 0), 0)
    : 0;
  const total = plan ? planKg(plan) : 0;

  return (
    <section
      className="route-scene sheet sheet-over"
      id="ruta"
      aria-labelledby="route-title"
      data-route-scene
    >
      <div className="route-stage">
        <img
          className="route-poster"
          src={`./landing/ruta-${waste}.jpg`}
          alt={`Mapa de Jerez con los viajes de ${waste === "TEX" ? "ropa" : "aceite"} del lunes 23 y cada contenedor coloreado por su lectura de las 06:00`}
          width="1600"
          height="1200"
        />
        <div className="route-panel">
          <h2 id="route-title" className="heading">
            La ruta del lunes 23
          </h2>
          <WasteToggle value={waste} onChange={props.onWaste} label="Residuo de la ruta" />
          <p className="clock">
            <span className="clock-time">{fmtClock(minute)}</span>
            <span className="clock-status">{describe(leg, minute, end)}</span>
          </p>
          <div className="route-progress" aria-hidden>
            <span style={{ width: `${total ? (kgSoFar / total) * 100 : 0}%` }} />
          </div>
          <p className="route-progress-label">
            {fmtKg(kgSoFar)} de {fmtKg(total)} kg recogidos
          </p>
          <dl className="kpis">
            <div>
              <dt>Contenedores</dt>
              <dd>{k ? fmtInt(k.n_containers) : "—"}</dd>
            </div>
            <div>
              <dt>Viajes</dt>
              <dd>{plan ? plan.trips.length : "—"}</dd>
            </div>
            <div>
              <dt>Recorrido</dt>
              <dd>{k ? `${fmtKm(k.km)} km` : "—"}</dd>
            </div>
            <div>
              <dt>Vuelta a la base</dt>
              <dd>{end !== null ? fmtClock(end) : "—"}</dd>
            </div>
            <div>
              <dt>Coste del día</dt>
              <dd>{plan ? fmtEuro2(planCost(plan)) : "—"}</dd>
            </div>
            <div>
              <dt>Desbordes esperados</dt>
              <dd>{k ? fmtDec2(k.expected_overflows) : "—"}</dd>
            </div>
          </dl>
          <label className="scrub">
            <span>Hora</span>
            <input
              type="range"
              min={480}
              max={end ? Math.ceil(end) : 900}
              step={1}
              value={Math.round(minute)}
              onChange={(e) => props.onMinute(Number(e.target.value))}
              aria-valuetext={fmtClock(minute)}
            />
          </label>
          <p className="route-hint">El reloj avanza al bajar por la página; también puedes moverlo a mano.</p>
          <ul className="route-legend">
            <li>
              <span className="line" style={{ background: palette.trip1 }} /> Viaje 1
            </li>
            <li>
              <span className="line" style={{ background: palette.trip2 }} /> Viaje 2
            </li>
            <li>
              <span className="swatch swatch-accent" /> Lleno a las 06:00
            </li>
          </ul>
        </div>
      </div>
      <ol className="route-steps">
        {story.map((step) => (
          <li key={step.title} className="route-step">
            <div className="route-step-card">
              <p className="route-step-time">{step.time}</p>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * La jornada del vehículo en una línea de tiempo de 08:00 a 15:00: cada tramo mide lo que dura, con la hora
 * en cada cambio y la leyenda debajo.
 */
export function Shift({ plan, waste }: { plan: DailyPlan | null; waste: Waste }) {
  const ctx = plan?.context;
  if (!plan || !ctx) return null;
  const unload = ctx.unload_min;
  const start = ctx.shift_start_min;
  const span = ctx.shift_end_min - start;
  const end = plan.kpis.end_min ?? start;
  type Segment = { key: string; from: number; to: number; tone: string; label: string; detail: string };
  const segments: Segment[] = [];
  for (const trip of plan.trips) {
    const back = trip.end_min - unload;
    segments.push({
      key: `t${trip.index}`,
      from: trip.start_min,
      to: back,
      tone: trip.index === 1 ? "trip1" : "trip2",
      label: `Viaje ${trip.index}`,
      detail: `${fmtDuration(back - trip.start_min)} · ${trip.stops.length} ${trip.stops.length === 1 ? "parada" : "paradas"} · ${fmtKg(tripKg(trip))} kg`,
    });
    segments.push({
      key: `u${trip.index}`,
      from: back,
      to: trip.end_min,
      tone: "unload",
      label: "Descarga",
      detail: fmtDuration(unload),
    });
  }
  segments.push({
    key: "free",
    from: end,
    to: ctx.shift_end_min,
    tone: "free",
    label: "Libre",
    detail: fmtDuration(ctx.shift_end_min - end),
  });
  // la hora solo donde cambia algo que se lee: cada salida, el fin y el cierre de la jornada
  const ticks = [...plan.trips.map((t) => t.start_min), end, ctx.shift_end_min];
  const at = (m: number) => `${((m - start) / span) * 100}%`;
  const legend = segments.filter((s, i) => s.tone !== "unload" || i === 1);

  return (
    <section className="shift" aria-labelledby="shift-title" data-reveal-group>
      <div className="shift-head" data-reveal>
        <h2 id="shift-title" className="heading-small">
          La jornada de {waste === "TEX" ? "ropa" : "aceite"}
        </h2>
        <p className="muted">
          Sale de Guadalcacín a las {fmtClock(start)}, descarga entre viaje y viaje y termina a las{" "}
          {fmtClock(end)}: quedan {fmtDuration(ctx.shift_end_min - end)} de margen.
        </p>
      </div>
      <figure className="timeline" data-reveal>
        <div className="timeline-track">
          {segments.map((s) => (
            <span
              key={s.key}
              className={`timeline-seg timeline-${s.tone}`}
              style={{ left: at(s.from), width: `calc(${at(s.to)} - ${at(s.from)})` }}
              title={`${s.label}: ${fmtClock(s.from)}–${fmtClock(s.to)}`}
            />
          ))}
        </div>
        <div className="timeline-ticks" aria-hidden="true">
          {ticks.map((m, i) => (
            <span
              key={m}
              style={{ left: at(m) }}
              className={i === 0 ? "is-first" : i === ticks.length - 1 ? "is-last" : undefined}
            >
              {fmtClock(m)}
            </span>
          ))}
        </div>
        <figcaption>
          <ul className="timeline-legend">
            {legend.map((s) => (
              <li key={s.key}>
                <span className={`timeline-dot timeline-${s.tone}`} />
                <strong>{s.label}</strong> {s.detail}
              </li>
            ))}
          </ul>
        </figcaption>
      </figure>
    </section>
  );
}
