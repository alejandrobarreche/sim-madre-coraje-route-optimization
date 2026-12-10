import { type ReactNode, useEffect, useState } from "react";
import type { ContainerState, Network, ScenarioResult, Waste } from "../../contracts/types";
import { fmtDay, fmtPct } from "../../lib/format";
import { type LandingMetrics, type RiskClass, riskClass } from "../data";
import { JerezMap, MapCard, project } from "../JerezMap";
import { reducedMotion } from "../motion";
import { WasteIcon } from "../ui";

const CLASS_TITLE: Record<RiskClass, string> = {
  mandatory: "Se recogen hoy",
  optional: "Se recogen si pilla de camino",
  wait: "Pueden esperar",
};
const classRule = (cls: RiskClass, tau: string) =>
  cls === "mandatory"
    ? `riesgo de ${tau} o más`
    : cls === "optional"
      ? `riesgo entre 1 % y ${tau}`
      : "riesgo por debajo del 1 %";

const describeContainer = (c: ContainerState) =>
  `${c.id} · ${c.barrio} · lleno al ${Math.round(c.fill_pct ?? 0)} % · ${fmtPct(c.overflow_prob ?? 0)} de riesgo`;

/** Un contenedor visto desde arriba; es un botón: al pulsarlo (o con el teclado) su detalle sale debajo. */
function Gauge(props: { c: ContainerState; cls: RiskClass; picked: boolean; onPick: () => void }) {
  const { c, cls } = props;
  const fill = Math.min(c.fill_pct ?? 0, 100) / 100;
  const id = `g-${c.id}`;
  return (
    <button
      type="button"
      className="gauge-btn"
      aria-pressed={props.picked}
      aria-label={describeContainer(c)}
      onClick={props.onPick}
    >
      <svg viewBox="0 0 32 32" className={`gauge gauge-${cls}`} aria-hidden="true">
        <clipPath id={id}>
          <circle cx="16" cy="16" r="11.5" />
        </clipPath>
        <rect
          x="0"
          y={4.5 + 23 * (1 - fill)}
          width="32"
          height="32"
          clipPath={`url(#${id})`}
          className="gauge-fill"
        />
        <circle cx="16" cy="16" r="13.5" className="gauge-ring" />
      </svg>
    </button>
  );
}

const DECISION: Record<RiskClass, string> = {
  mandatory: "Se recoge hoy",
  optional: "Se recoge si pilla de camino",
  wait: "Puede esperar",
};

/**
 * Apertura de un escenario: el mapa de Jerez con cada contenedor coloreado por lo que se decide hoy. Recorre
 * solo los que se recogen; el detalle sale únicamente mientras se señala uno. Con sensores cada punto emite su lectura; sin
 * sensores lleva un halo del tamaño de su incertidumbre.
 */
function DayIntro(props: {
  network: Network;
  result: ScenarioResult | null;
  tau: number;
  waste: Waste;
  scenario: "S1" | "S2";
  id: string;
  title: string;
  children: ReactNode;
}) {
  const { waste, tau, scenario } = props;
  const own = props.result?.containers ?? [];
  const urgent = [...own]
    .filter((c) => riskClass(c, tau) !== "wait")
    .sort((a, b) => (b.overflow_prob ?? 0) - (a.overflow_prob ?? 0));
  const [pick, setPick] = useState<{ waste: Waste; id: string } | null>(null);
  const [auto, setAuto] = useState(0);
  const pickedId = pick?.waste === waste ? pick.id : null;
  const activeId = pickedId ?? urgent[auto % Math.max(urgent.length, 1)]?.id;
  const active = own.find((c) => c.id === activeId);
  const setPicked = (id: string) => setPick({ waste, id });
  const next = props.result?.plan?.context?.next_opportunity;
  const word = waste === "TEX" ? "ropa" : "aceite";
  const titleId = `${props.id}-title`;

  useEffect(() => {
    if (pickedId || reducedMotion()) return;
    const t = window.setInterval(() => setAuto((a) => a + 1), 2600);
    return () => window.clearInterval(t);
  }, [pickedId]);

  return (
    <section className="intro tone-night" id={props.id} aria-labelledby={titleId}>
      <div className="intro-stage">
        <figure className="intro-map">
          <JerezMap
            network={props.network}
            label={`Contenedores de ${word} de Jerez y lo que se decide con ellos el lunes 23`}
          >
            {own.map((c, i) => {
              const [x, y] = project(c.lat, c.lon);
              const cls = riskClass(c, tau);
              const on = c.id === activeId;
              const spread = Math.max((c.fill_pct_high ?? 0) - (c.fill_pct_low ?? 0), 0);
              return (
                // biome-ignore lint/a11y/useSemanticElements: dentro de un SVG no cabe un <button>
                <g
                  key={c.id}
                  className={`sensor-pt is-${cls}${on ? " is-on" : ""}`}
                  role="button"
                  tabIndex={0}
                  aria-label={describeContainer(c)}
                  onMouseEnter={() => setPicked(c.id)}
                  onMouseLeave={() => setPick(null)}
                  onFocus={() => setPicked(c.id)}
                  onBlur={() => setPick(null)}
                  onClick={() => setPicked(c.id)}
                  onKeyDown={(e) => e.key === "Enter" && setPicked(c.id)}
                >
                  {scenario === "S1" ? (
                    <circle
                      className="sensor-ping"
                      cx={x}
                      cy={y}
                      r="10"
                      style={{ animationDelay: `${(i % 12) * 0.35}s` }}
                    />
                  ) : (
                    // el halo crece con el ancho del intervalo del 80 %: cuanto más dudoso, más grande
                    <circle
                      className="estimate-halo"
                      cx={x}
                      cy={y}
                      r={10 + spread * 0.35}
                      style={{ animationDelay: `${(i % 9) * 0.4}s` }}
                    />
                  )}
                  <circle className="sensor-dot" cx={x} cy={y} r={on ? 14 : 9} />
                </g>
              );
            })}
          </JerezMap>
          {active && pickedId && (
            <MapCard at={project(active.lat, active.lon)}>
              <p className="intro-card-title">
                <WasteIcon waste={waste} /> {active.id}
              </p>
              <p className="intro-card-sub">
                {scenario === "S1"
                  ? `${active.barrio} · lectura de las 06:00: ${Math.round(active.fill_pct ?? 0)} %`
                  : `${active.barrio} · estimado: ${Math.round(active.fill_pct ?? 0)} %, entre ${Math.round(active.fill_pct_low ?? 0)} y ${Math.round(active.fill_pct_high ?? 0)} %`}
              </p>
              <p className="intro-card-sub">
                {fmtPct(active.overflow_prob ?? 0)} de riesgo de desbordarse antes{" "}
                {next ? `del ${fmtDay(next)}` : "de la siguiente ruta"}
              </p>
              <p className={`intro-card-when is-${riskClass(active, tau)}`}>
                {DECISION[riskClass(active, tau)]}
              </p>
            </MapCard>
          )}
        </figure>
        <p className="intro-hint">
          Los {own.length} contenedores de {word}{" "}
          {scenario === "S1" ? "a las 06:00 del lunes 23" : "estimados para el lunes 23"}; pasa por uno
        </p>
      </div>
      <header className="intro-text">
        <h2 id={titleId} className="heading">
          {props.title}
        </h2>
        <div className="intro-side">{props.children}</div>
      </header>
    </section>
  );
}

export function SensorIntro(props: {
  network: Network;
  s1: Record<Waste, ScenarioResult | null>;
  metrics: LandingMetrics | null;
  waste: Waste;
}) {
  return (
    <DayIntro
      network={props.network}
      result={props.s1[props.waste]}
      tau={props.metrics?.plan_s1?.policy_tau ?? 0.1}
      waste={props.waste}
      scenario="S1"
      id="sensores"
      title="Con sensores, cada contenedor dice a las 06:00 cómo está"
    >
      <p className="lead">
        Un sensor de ultrasonidos mide cada mañana el llenado de los 90 contenedores y lo envía antes de que
        salga el camión. Ya no hace falta ir a mirar: se va solo a los que lo necesitan.
      </p>
      <p className="lead">
        Con la lectura del lunes 23 y lo rápido que se ha llenado cada uno las semanas anteriores, se decide
        qué contenedores se recogen hoy y en qué orden. El que se quede fuera espera a la siguiente ruta: el
        miércoles 25 la ropa y el lunes 30 el aceite.
      </p>
    </DayIntro>
  );
}

export function EstimateIntro(props: {
  network: Network;
  s2: Record<Waste, ScenarioResult | null>;
  metrics: LandingMetrics | null;
  waste: Waste;
}) {
  const tau = props.metrics?.plan_s2?.policy_tau?.[props.waste] ?? 0.12;
  return (
    <DayIntro
      network={props.network}
      result={props.s2[props.waste]}
      tau={tau}
      waste={props.waste}
      scenario="S2"
      id="sin-sensores"
      title="Sin sensores, hay que estimar cuánto lleva cada contenedor"
    >
      <p className="lead">
        Aquí no hay lecturas. Lo único que se sabe es lo que anotó el conductor en cada visita de los dos
        últimos años: cuántos kilos sacó y cómo encontró el contenedor.
      </p>
      <p className="lead">
        Con eso, un modelo estima cuánto ha entrado en cada uno desde que se vació y con qué margen de error.
        El halo de cada punto es esa duda: cuanto más grande, menos se sabe. Como nunca hay certeza, se acepta
        un riesgo máximo del {fmtPct(tau)} de que un contenedor rebose antes de la siguiente ruta.
      </p>
    </DayIntro>
  );
}

// el eje de riesgo va en escala logarítmica de 0,1 % a 100 %; por debajo no se dibuja (no decide nada hoy)
const LOG_MIN = -3;
const COLUMNS = 18;
const STEP_PX = 38;
const xOf = (p: number) => (Math.log10(Math.max(p, 10 ** LOG_MIN)) - LOG_MIN) / -LOG_MIN;
const pctPos = (p: number) => `${xOf(p) * 100}%`;

export function Rule({
  s1,
  metrics,
  waste,
}: {
  s1: Record<Waste, ScenarioResult | null>;
  metrics: LandingMetrics | null;
  waste: Waste;
}) {
  const tau = metrics?.plan_s1?.policy_tau ?? 0.1;
  const containers = [...(s1[waste]?.containers ?? [])].sort(
    (a, b) => (b.overflow_prob ?? 0) - (a.overflow_prob ?? 0) || (b.fill_pct ?? 0) - (a.fill_pct ?? 0),
  );
  const counts = {
    mandatory: containers.filter((c) => riskClass(c, tau) === "mandatory").length,
    optional: containers.filter((c) => riskClass(c, tau) === "optional").length,
    wait: containers.filter((c) => riskClass(c, tau) === "wait").length,
  };
  // cada contenedor cae en una columna del eje; los de la misma columna se apilan como en un histograma
  const stacks = new Map<number, number>();
  const dots = containers
    .filter((c) => (c.overflow_prob ?? 0) >= 10 ** LOG_MIN)
    .map((c) => {
      const col = Math.min(Math.floor(xOf(c.overflow_prob ?? 0) * COLUMNS), COLUMNS - 1);
      const row = stacks.get(col) ?? 0;
      stacks.set(col, row + 1);
      return { c, col, row };
    });
  const tallest = Math.max(1, ...stacks.values());
  const next = s1[waste]?.plan?.context?.next_opportunity;
  const example = containers[0];
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = containers.find((c) => c.id === pickedId) ?? example;
  const tauText = fmtPct(tau);
  const word = waste === "TEX" ? "ropa" : "aceite";
  const vehicle = waste === "TEX" ? "el camión" : "la furgoneta";
  const zones: { cls: RiskClass; from: number; to: number }[] = [
    { cls: "wait", from: 10 ** LOG_MIN, to: 0.01 },
    { cls: "optional", from: 0.01, to: tau },
    { cls: "mandatory", from: tau, to: 1 },
  ];

  return (
    <section className="rule sheet sheet-over" aria-labelledby="rule-title">
      <header className="intro-head">
        <h2 id="rule-title" className="heading">
          Se recoge hoy lo que se desbordaría antes de la próxima ruta
        </h2>
        <div className="intro-side">
          <p className="lead">
            A cada contenedor se le suma lo que le entrará hasta que vuelva {vehicle}. Si con eso hay{" "}
            {tauText} de probabilidad o más de que pase del 100 %, va en la ruta de hoy. Si el riesgo es
            pequeño pero no nulo, entra solo si desviarse cuesta menos que el desborde que evita.
          </p>
        </div>
      </header>

      <div className="panel" data-reveal-group>
        <figure className="panel-g risk-figure" data-reveal>
          <p className="lab">
            <WasteIcon waste={waste} />
            Los {containers.length} contenedores de {word} el lunes 23, por su riesgo de desbordarse; pulsa
            uno
          </p>
          <div className="risk-plot" style={{ height: `${tallest * STEP_PX + 40}px` }}>
            {zones.map((z) => (
              <span
                key={z.cls}
                className={`risk-zone risk-zone-${z.cls}`}
                style={{ left: pctPos(z.from), width: `calc(${pctPos(z.to)} - ${pctPos(z.from)})` }}
              />
            ))}
            {[0.01, tau].map((t) => (
              <span key={t} className="risk-limit" style={{ left: pctPos(t) }}>
                <span>{fmtPct(t)}</span>
              </span>
            ))}
            {dots.map(({ c, col, row }) => (
              <span
                key={c.id}
                className="risk-dot"
                style={{ left: `${((col + 0.5) / COLUMNS) * 100}%`, bottom: `${row * STEP_PX + 4}px` }}
              >
                <Gauge
                  c={c}
                  cls={riskClass(c, tau)}
                  picked={c.id === picked?.id}
                  onPick={() => setPickedId(c.id)}
                />
              </span>
            ))}
          </div>
          <div className="risk-axis" aria-hidden="true">
            {[0.001, 0.01, 0.1, 1].map((t) => (
              <span key={t} style={{ left: pctPos(t) }}>
                {fmtPct(t, t < 0.01 ? 1 : 0)}
              </span>
            ))}
          </div>
          <ul className="risk-legend">
            {zones.map((z) => (
              <li
                key={z.cls}
                className={`risk-legend-${z.cls}`}
                style={{ left: pctPos(z.from), width: `calc(${pctPos(z.to)} - ${pctPos(z.from)})` }}
              >
                <strong>
                  {counts[z.cls]} · {CLASS_TITLE[z.cls]}
                </strong>
                <span>{classRule(z.cls, tauText)}</span>
              </li>
            ))}
          </ul>
        </figure>

        <div className="panel-c" data-reveal>
          <p className="claim">
            {counts.mandatory} contenedores de {word} entran hoy sí o sí; {counts.optional} más, solo si
            pillan de camino.
          </p>
          <ol className="rule-steps">
            <li>
              <span className="rule-step-n">1</span>
              <div>
                <p className="rule-step-title">Lo que tiene ahora</p>
                <p>La lectura del sensor a las 06:00.</p>
              </div>
            </li>
            <li>
              <span className="rule-step-n">2</span>
              <div>
                <p className="rule-step-title">Lo que entrará</p>
                <p>
                  Su ritmo de llenado por los días que faltan hasta la siguiente ruta
                  {next ? `, el ${fmtDay(next)} a las 15:00` : ""}, con más depósitos el fin de semana.
                </p>
              </div>
            </li>
            <li>
              <span className="rule-step-n">3</span>
              <div>
                <p className="rule-step-title">¿Pasa del 100 %?</p>
                <p>
                  Con {tauText} de probabilidad o más, se recoge hoy. Entre 1 % y {tauText}, entra si su
                  desborde esperado cuesta más que el desvío.
                </p>
              </div>
            </li>
          </ol>
          <p className="risk-picked" aria-live="polite">
            {picked ? describeContainer(picked) : "Pulsa un contenedor para ver su detalle."}
          </p>
        </div>
      </div>
    </section>
  );
}
