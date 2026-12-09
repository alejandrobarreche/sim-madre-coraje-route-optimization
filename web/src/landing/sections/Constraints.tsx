import type { ReactNode } from "react";
import type { DailyPlan, ScenarioResult, Waste } from "../../contracts/types";
import { fmtClock, fmtEuro, fmtEuro2, fmtInt, fmtKm } from "../../lib/format";
import { type LandingMetrics, riskClass } from "../data";
import { Assumption } from "../ui";

const T0 = 480;
const T1 = 900;
const W = 320;
/** Posición horizontal de una hora en las líneas de tiempo de 08:00 a 15:00. */
const xAt = (min: number) => 16 + ((min - T0) / (T1 - T0)) * (W - 32);

function Card(props: { n: number; title: string; real: string; today?: string; art: ReactNode }) {
  return (
    <article className="rule-card" data-reveal>
      <div className="rule-card-art">{props.art}</div>
      <p className="rule-card-n">{String(props.n).padStart(2, "0")}</p>
      <h3 className="rule-card-title">{props.title}</h3>
      <p className="rule-card-real">{props.real}</p>
      {props.today && (
        <p className="rule-card-today">
          <span>Lunes 23</span> {props.today}
        </p>
      )}
    </article>
  );
}

function Hours({ y }: { y: number }) {
  return (
    <g className="art-hours">
      {[480, 600, 720, 900].map((m) => (
        <text key={m} x={xAt(m)} y={y} textAnchor="middle">
          {fmtClock(m)}
        </text>
      ))}
    </g>
  );
}

/** Tres contenedores: el que se recoge seguro, el que se recoge si compensa y el que espera. */
function ArtChoose() {
  const bins = [
    { x: 40, level: 0.95, cls: "is-over", label: "hoy" },
    { x: 130, level: 0.6, cls: "is-mid", label: "si compensa" },
    { x: 220, level: 0.2, cls: "is-low", label: "otro día" },
  ];
  return (
    <svg viewBox={`0 0 ${W} 160`} aria-hidden="true">
      {bins.map((b) => (
        <g key={b.x} className={b.cls}>
          <rect
            className="art-level"
            x={b.x + 4}
            y={34 + 82 * (1 - b.level)}
            width={52}
            height={82 * b.level}
            rx="3"
          />
          <rect className="art-outline" x={b.x} y={30} width={60} height={90} rx="6" />
          <rect className="art-outline" x={b.x - 5} y={22} width={70} height={8} rx="3" />
          <text className="art-label" x={b.x + 30} y={142} textAnchor="middle">
            {b.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** La base y un viaje que sale, pasa por varios contenedores y vuelve. */
function ArtLoop({ trips }: { trips: number }) {
  return (
    <svg viewBox={`0 0 ${W} 160`} aria-hidden="true">
      <path className="art-route" d="M70 92 C 90 30, 170 20, 210 40 S 280 110, 230 130 S 110 140, 70 92" />
      {trips > 1 && <path className="art-route is-second" d="M70 92 C 40 60, 30 30, 60 24 S 110 50, 70 92" />}
      {[
        [130, 34],
        [210, 40],
        [262, 96],
        [190, 134],
        [120, 128],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} className="art-stop" cx={x} cy={y} r="7" />
      ))}
      <g className="art-base" transform="translate(52 76)">
        <path d="M0 14 L18 0 L36 14 V36 H0 Z" />
      </g>
      <text className="art-label" x="70" y="158" textAnchor="middle">
        Guadalcacín
      </text>
    </svg>
  );
}

/** La carga de cada viaje frente a la carga útil del vehículo. */
function ArtLoad({ plan }: { plan: DailyPlan | null }) {
  const cap = plan?.context?.vehicle_capacity_kg ?? 1400;
  const trips = plan?.trips ?? [];
  const barW = W - 120;
  return (
    <svg viewBox={`0 0 ${W} 160`} aria-hidden="true">
      {trips.slice(0, 3).map((t, i) => {
        const y = 30 + i * 44;
        return (
          <g key={t.index}>
            <text className="art-label" x="8" y={y + 17}>
              Viaje {i + 1}
            </text>
            <rect className="art-track" x="78" y={y} width={barW} height="24" rx="4" />
            <rect
              className="art-load"
              x="78"
              y={y}
              width={(Math.min(t.load_kg, cap) / cap) * barW}
              height="24"
              rx="4"
            />
            <text className="art-value" x={86} y={y + 17}>
              {fmtInt(t.load_kg)} kg
            </text>
          </g>
        );
      })}
      <line
        className="art-limit"
        x1={78 + barW}
        x2={78 + barW}
        y1="18"
        y2={30 + Math.max(trips.length, 1) * 44 - 12}
      />
      <text className="art-label" x={78 + barW} y="12" textAnchor="middle">
        {fmtInt(cap)} kg
      </text>
    </svg>
  );
}

/** La jornada: los viajes sobre una línea de 08:00 a 15:00 y el límite del final. */
function ArtShift({ plan }: { plan: DailyPlan | null }) {
  const trips = plan?.trips ?? [];
  return (
    <svg viewBox={`0 0 ${W} 160`} aria-hidden="true">
      <rect className="art-track" x={xAt(T0)} y="60" width={xAt(T1) - xAt(T0)} height="28" rx="4" />
      {trips.map((t) => (
        <rect
          key={t.index}
          className="art-load"
          x={xAt(t.start_min)}
          y="60"
          width={Math.max(xAt(t.end_min) - xAt(t.start_min) - 2, 2)}
          height="28"
          rx="4"
        />
      ))}
      <line className="art-limit" x1={xAt(T1)} x2={xAt(T1)} y1="46" y2="102" />
      {plan?.kpis.end_min != null && (
        <text className="art-value-dark" x={xAt(plan.kpis.end_min)} y="40" textAnchor="middle">
          vuelve {fmtClock(plan.kpis.end_min)}
        </text>
      )}
      <Hours y={124} />
    </svg>
  );
}

/** La ventana de Centro: de 08:00 a 11:00, con las llegadas a Centro de hoy. */
function ArtCentro({ arrivals, end }: { arrivals: number[]; end: number }) {
  return (
    <svg viewBox={`0 0 ${W} 160`} aria-hidden="true">
      <rect className="art-track" x={xAt(T0)} y="60" width={xAt(T1) - xAt(T0)} height="28" rx="4" />
      <rect className="art-window" x={xAt(T0)} y="60" width={xAt(end) - xAt(T0)} height="28" rx="4" />
      <text className="art-value" x={xAt(T0) + 8} y="79">
        carga y descarga
      </text>
      {arrivals.map((m) => (
        <circle key={m} className="art-stop" cx={xAt(m)} cy="44" r="6" />
      ))}
      <line className="art-limit" x1={xAt(end)} x2={xAt(end)} y1="34" y2="102" />
      <Hours y={124} />
    </svg>
  );
}

/** Una balanza: el desvío para recoger un opcional frente al desborde que evita. */
function ArtBalance() {
  return (
    <svg viewBox={`0 0 ${W} 160`} aria-hidden="true">
      <path className="art-beam" d="M160 30 V128 M118 128 H202" />
      <g transform="rotate(-8 160 36)">
        <line className="art-beam" x1="60" y1="36" x2="260" y2="36" />
        <path className="art-pan" d="M40 70 H100 L90 84 H50 Z" />
        <line className="art-thread" x1="60" y1="36" x2="44" y2="70" />
        <line className="art-thread" x1="60" y1="36" x2="96" y2="70" />
        <path className="art-pan is-risk" d="M220 70 H280 L270 84 H230 Z" />
        <line className="art-thread" x1="260" y1="36" x2="224" y2="70" />
        <line className="art-thread" x1="260" y1="36" x2="276" y2="70" />
      </g>
      <text className="art-label" x="66" y="112" textAnchor="middle">
        el desvío
      </text>
      <text className="art-label" x="254" y="112" textAnchor="middle">
        el desborde
      </text>
    </svg>
  );
}

/**
 * Las reglas que cumple la ruta, sin fórmulas: cada una con un dibujo, lo que significa en la calle y su
 * valor el lunes 23 (de results/). El modelo matemático completo está en el informe.
 */
export function Constraints(props: {
  s1: Record<Waste, ScenarioResult | null>;
  metrics: LandingMetrics | null;
}) {
  const { s1, metrics } = props;
  const plan = s1.TEX?.plan ?? null;
  const ctx = plan?.context;
  const tau = metrics?.plan_s1?.policy_tau ?? 0.1;
  const count = (cls: string) => (s1.TEX?.containers ?? []).filter((c) => riskClass(c, tau) === cls).length;
  const restrictedIds = new Set((s1.TEX?.containers ?? []).filter((c) => c.restricted).map((c) => c.id));
  const centroArrivals = (plan?.trips ?? [])
    .flatMap((t) => t.stops)
    .filter((s) => restrictedIds.has(s.container_id))
    .map((s) => s.arrival_min);
  const centroEnd = ctx?.restricted_end_min ?? 660;
  const unitOverflow = (w: Waste) => {
    const d = metrics?.diagnosis?.by_waste[w];
    const f = metrics?.fixed_routes?.[w];
    return d && f && d.overflow_visits ? f.overflow_cost_eur / d.overflow_visits : null;
  };
  const overTex = unitOverflow("TEX");
  const overAce = unitOverflow("ACE");
  const trips = plan?.trips.length ?? 0;
  const k = plan?.kpis;

  return (
    <section className="constraints" aria-labelledby="constraints-title">
      <header className="section-head" data-reveal-group>
        <p className="eyebrow" data-reveal>
          Escenario 1 · la ruta
        </p>
        <h2 id="constraints-title" className="heading heading-wide" data-reveal>
          Seis reglas que cumple cada ruta
        </h2>
        <p className="lead lead-wide" data-reveal>
          Con la lista del día, el optimizador busca el orden de paradas más barato que respete lo que pasa en
          la calle: lo que cabe en el camión, el horario del conductor y las calles peatonales de Centro. Los
          dibujos usan la ruta de ropa del lunes 23.
        </p>
      </header>

      <div className="rule-cards" data-reveal-group>
        <Card
          n={1}
          title="Va a por los urgentes"
          real="Los que se desbordarían antes de la siguiente ruta entran sí o sí. Los dudosos, solo si compensa ir. El resto espera."
          today={
            s1.TEX ? `${count("mandatory")} obligatorios y ${count("optional")} dudosos de ropa.` : undefined
          }
          art={<ArtChoose />}
        />
        <Card
          n={2}
          title="Sale y vuelve a la base"
          real="Cada viaje empieza y acaba en Guadalcacín, donde se clasifica la ropa y el aceite va a la fábrica de jabón."
          today={
            plan ? `${trips} ${trips === 1 ? "viaje" : "viajes"} y ${fmtKm(plan.kpis.km)} km.` : undefined
          }
          art={<ArtLoop trips={trips} />}
        />
        <Card
          n={3}
          title="No carga más de lo que cabe"
          real="Cuando el camión se llena, vuelve a descargar y sale otra vez. Por eso un día puede tener varios viajes."
          today={
            ctx ? `Carga útil de ${fmtInt(ctx.vehicle_capacity_kg)} kg en el camión de ropa.` : undefined
          }
          art={<ArtLoad plan={plan} />}
        />
        <Card
          n={4}
          title="Termina antes de las 15:00"
          real="El conductor sale a las 08:00 y tiene que estar de vuelta, con la última carga descargada, antes del fin del turno."
          today={
            ctx
              ? `${fmtInt(ctx.service_min)} min por contenedor y ${fmtInt(ctx.unload_min)} min por descarga.`
              : undefined
          }
          art={<ArtShift plan={plan} />}
        />
        <Card
          n={5}
          title="Centro, solo por la mañana"
          real="Los contenedores de Centro están en calles peatonales: el vaciado tiene que empezar antes de que cierre la carga y descarga."
          today={
            centroArrivals.length
              ? `${centroArrivals.length} ${centroArrivals.length === 1 ? "parada" : "paradas"} en Centro, a las ${fmtClock(Math.max(...centroArrivals))}${centroArrivals.length === 1 ? "" : " la última"}.`
              : "Ninguna parada en Centro."
          }
          art={<ArtCentro arrivals={centroArrivals} end={centroEnd} />}
        />
        <Card
          n={6}
          title="Deja uno solo si compensa"
          real="Aplazar un contenedor dudoso tiene un precio: su probabilidad de desbordarse por lo que cuesta un desborde. Si desviarse cuesta menos, se recoge."
          today={
            overTex !== null && overAce !== null
              ? `Un desborde cuesta ${fmtEuro(overTex)} en ropa y ${fmtEuro(overAce)} en aceite.`
              : undefined
          }
          art={<ArtBalance />}
        />
      </div>

      {k && (
        <div className="objective-row" data-reveal-group>
          <p className="objective-intro" data-reveal>
            Entre todas las rutas que cumplen las seis reglas, elegimos la más barata:
          </p>
          <div className="objective-sum" data-reveal>
            <div>
              <span>Kilómetros</span>
              <strong>{fmtEuro2(k.route_cost_eur)}</strong>
            </div>
            <span className="objective-op">+</span>
            <div>
              <span>Horas del conductor</span>
              <strong>{fmtEuro2(k.driver_cost_eur)}</strong>
            </div>
            <span className="objective-op">=</span>
            <div className="is-total">
              <span>Coste de la ruta de ropa</span>
              <strong>{fmtEuro2(k.cost_eur)}</strong>
            </div>
          </div>
          <p className="caption" data-reveal>
            Lo calcula OR-Tools, que para en un número fijo de soluciones para dar siempre la misma ruta (
            <Assumption id="S-04" />
            ), y lo comprobamos con un modelo exacto en HiGHS. Las ecuaciones completas están en el informe.
          </p>
        </div>
      )}
    </section>
  );
}
