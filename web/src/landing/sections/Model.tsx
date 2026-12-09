import { useState } from "react";
import type { ContainerState, ScenarioResult, Waste } from "../../contracts/types";
import { fmtDay, fmtPct } from "../../lib/format";
import { type LandingMetrics, type RiskClass, riskClass } from "../data";
import { Flora } from "../Flora";
import { SectionHead, WasteIcon } from "../ui";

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
  const hidden = containers.length - dots.length;
  const tallest = Math.max(1, ...stacks.values());
  const next = s1[waste]?.plan?.context?.next_opportunity;
  const example = containers[0];
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = containers.find((c) => c.id === pickedId) ?? example;
  const tauText = fmtPct(tau);
  const word = waste === "TEX" ? "ropa" : "aceite";
  const zones: { cls: RiskClass; from: number; to: number }[] = [
    { cls: "wait", from: 10 ** LOG_MIN, to: 0.01 },
    { cls: "optional", from: 0.01, to: tau },
    { cls: "mandatory", from: tau, to: 1 },
  ];

  return (
    <section className="rule sheet sheet-over" id="sensores" aria-labelledby="rule-title">
      <SectionHead
        id="rule-title"
        eyebrow="Escenario 1 · con sensores"
        title="Se recoge hoy lo que se desbordaría antes de la próxima ruta"
        lead="Cada mañana a las 06:00 llega la lectura de los 90 contenedores. Con ella y con el ritmo de llenado de los días anteriores calculamos la probabilidad de que cada uno rebose antes de que vuelva el camión."
      />

      <div className="panel" data-reveal-group>
        <figure className="panel-g risk-figure" data-reveal>
          <p className="lab">
            <WasteIcon waste={waste} />
            Los {containers.length} contenedores de {word} el lunes 23, por su riesgo de desbordarse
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
          <figcaption>
            Cada círculo es un contenedor, lleno hasta su lectura de las 06:00 y colocado según su riesgo
            {hidden > 0 ? `; otros ${hidden} tienen menos de un 0,1 % y no se dibujan` : ""}. Púlsalo para ver
            su detalle.
          </figcaption>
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

export function CentroBand({ restricted }: { restricted?: number }) {
  return (
    <section className="band sheet sheet-over" aria-labelledby="centro-title">
      <div className="band-picture" data-shutter>
        <img
          src="./landing/el-gallo-azul-jerez.jpg"
          alt="El edificio de El Gallo Azul y el reloj de Pedro Domecq al principio de la calle Larga, en el centro de Jerez"
          width="2560"
          height="1707"
        />
      </div>
      <div className="band-copy" data-reveal-group>
        <Flora kind="geranios" className="flora-sill" />
        <h2 id="centro-title" className="heading" data-reveal>
          Centro, de 08:00 a 11:00
        </h2>
        <p data-reveal>
          Los {restricted ?? 11} contenedores del barrio Centro están en calles peatonales con carga y
          descarga solo por la mañana. Es la restricción que más condiciona el orden de las paradas.
        </p>
        <p className="caption" data-reveal>
          El Gallo Azul, al principio de la calle Larga.
        </p>
      </div>
    </section>
  );
}
