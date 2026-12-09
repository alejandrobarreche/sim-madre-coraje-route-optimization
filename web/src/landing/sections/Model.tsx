import { useState } from "react";
import type { ContainerState, ScenarioResult, Waste } from "../../contracts/types";
import { fmtDay, fmtPct } from "../../lib/format";
import { type LandingMetrics, type RiskClass, riskClass } from "../data";
import { Flora } from "../Flora";
import { WasteIcon, WasteToggle } from "../ui";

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

export function Rule({
  s1,
  metrics,
}: {
  s1: Record<Waste, ScenarioResult | null>;
  metrics: LandingMetrics | null;
}) {
  const [waste, setWaste] = useState<Waste>("TEX");
  const tau = metrics?.plan_s1?.policy_tau ?? 0.1;
  const containers = [...(s1[waste]?.containers ?? [])].sort(
    (a, b) => (b.overflow_prob ?? 0) - (a.overflow_prob ?? 0) || (b.fill_pct ?? 0) - (a.fill_pct ?? 0),
  );
  const groups = (["mandatory", "optional", "wait"] as const).map((cls) => ({
    cls,
    items: containers.filter((c) => riskClass(c, tau) === cls),
  }));
  const next = s1[waste]?.plan?.context?.next_opportunity;
  const example = groups[0]?.items[0];
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = containers.find((c) => c.id === pickedId) ?? example;
  const tauText = fmtPct(tau);

  return (
    <section className="rule sheet sheet-over" id="sensores" aria-labelledby="rule-title">
      <header className="section-head" data-reveal-group>
        <p className="eyebrow" data-reveal>
          Escenario 1 · con sensores
        </p>
        <h2 id="rule-title" className="heading heading-wide" data-reveal>
          Se recoge hoy lo que se desbordaría antes de la próxima ruta
        </h2>
        <p className="lead lead-wide" data-reveal>
          Cada mañana a las 06:00 llega la lectura de los 90 contenedores. Sabemos cuánto tiene cada uno y,
          por las lecturas de los días anteriores, a qué ritmo se llena. Con eso calculamos qué probabilidad
          tiene de rebosar antes de que vuelva a pasar el camión.
        </p>
      </header>

      <ol className="rule-steps" data-reveal-group>
        <li data-reveal>
          <span className="rule-step-n">1</span>
          <p className="rule-step-title">Lo que tiene ahora</p>
          <p>
            La lectura del sensor a las 06:00
            {example ? `: ${example.id} está al ${Math.round(example.fill_pct ?? 0)} %.` : "."}
          </p>
        </li>
        <li data-reveal>
          <span className="rule-step-n">2</span>
          <p className="rule-step-title">Lo que entrará</p>
          <p>
            Su ritmo de llenado por los días que faltan hasta la siguiente ruta
            {next ? `, el ${fmtDay(next)} a las 15:00` : ""}, con más depósitos el fin de semana.
          </p>
        </li>
        <li data-reveal>
          <span className="rule-step-n">3</span>
          <p className="rule-step-title">¿Pasa del 100 %?</p>
          <p>
            Si la probabilidad es de {tauText} o más, se recoge hoy sí o sí
            {example ? `: la de ${example.id} es del ${fmtPct(example.overflow_prob ?? 0)}.` : "."}
          </p>
        </li>
      </ol>

      <figure className="rule-figure" data-reveal>
        <div className="rule-figure-head">
          <p className="rule-figure-title">
            <WasteIcon waste={waste} />
            Los contenedores de {waste === "TEX" ? "ropa" : "aceite"} el lunes 23
          </p>
          <WasteToggle value={waste} onChange={setWaste} label="Residuo de la regla" />
        </div>
        <div className="risk-groups">
          {groups.map((g) => (
            <div key={g.cls} className={`risk-group risk-${g.cls}`}>
              <p className="risk-head">
                <strong>
                  {g.items.length} · {CLASS_TITLE[g.cls]}
                </strong>
                <span className="muted">{classRule(g.cls, tauText)}</span>
              </p>
              {/* los que pueden esperar no se dibujan uno a uno: no deciden nada hoy */}
              {g.cls === "wait" ? (
                <p className="risk-rest">El resto de la red: ni se acercan al umbral.</p>
              ) : (
                <div className="gauges">
                  {g.items.map((c) => (
                    <Gauge
                      key={c.id}
                      c={c}
                      cls={g.cls}
                      picked={c.id === picked?.id}
                      onPick={() => setPickedId(c.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        <p className="risk-picked" aria-live="polite">
          {picked ? describeContainer(picked) : "Pulsa un contenedor para ver su detalle."}
        </p>
        <figcaption>
          Cada círculo es un contenedor visto desde arriba, lleno hasta su lectura de las 06:00; púlsalo para
          ver su barrio y su riesgo. Los del medio entran en la ruta solo si su desborde esperado cuesta más
          que el desvío para recogerlos.
        </figcaption>
      </figure>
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
