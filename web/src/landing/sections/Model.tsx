import { useState } from "react";
import type { ContainerState, ScenarioResult, Waste } from "../../contracts/types";
import { fmtPct } from "../../lib/format";
import { type LandingMetrics, type RiskClass, riskClass } from "../data";
import { Flora } from "../Flora";
import { Tex, WasteToggle } from "../ui";

const CLASS_TEXT: Record<RiskClass, { title: string; rule: string }> = {
  mandatory: { title: "Obligatorios hoy", rule: "p ≥ τ" },
  optional: { title: "Opcionales", rule: "1 % ≤ p < τ" },
  wait: { title: "Pueden esperar", rule: "p < 1 %" },
};

function Gauge({ c, cls }: { c: ContainerState; cls: RiskClass }) {
  const fill = Math.min(c.fill_pct ?? 0, 100) / 100;
  const id = `g-${c.id}`;
  return (
    <svg
      viewBox="0 0 32 32"
      className={`gauge gauge-${cls}`}
      role="img"
      aria-label={`${c.id}: ${fmtPct(c.overflow_prob ?? 0)} de riesgo`}
    >
      <title>{`${c.id} · ${c.barrio} · lleno al ${Math.round(c.fill_pct ?? 0)} % · riesgo ${fmtPct(c.overflow_prob ?? 0)}`}</title>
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

  return (
    <section className="rule" id="sensores" aria-labelledby="rule-title" data-reveal-group>
      <div className="rule-text">
        <h2 id="rule-title" className="heading" data-reveal>
          Con sensores
        </h2>
        <p className="lead" data-reveal>
          Cada mañana a las 06:00 llega la lectura de los 90 contenedores. Para cada uno calculamos la
          probabilidad de que se desborde antes de la siguiente ruta.
        </p>
        <div data-reveal>
          <Tex block>
            {String.raw`\begin{aligned} p_i &= P\big(L_i(H) \ge 100\big) \\ &= 1 - \Phi\!\left(\frac{100 - \ell_i - r_i\, D(t_0, H)}{\sigma_i}\right) \end{aligned}`}
          </Tex>
        </div>
        <p data-reveal>
          <Tex>{String.raw`\ell_i`}</Tex> es la lectura, <Tex>{"r_i"}</Tex> el ritmo de llenado que dan las
          lecturas anteriores y <Tex>{"D(t_0,H)"}</Tex> los días que quedan hasta el fin de la siguiente ruta
          {next ? `, el ${next.split("-").reverse().slice(0, 2).join("/")}` : ""}, con el efecto del día de la
          semana. Si <Tex>{String.raw`p_i \ge \tau`}</Tex> = {fmtPct(tau)}, se recoge hoy sí o sí (S-12).
        </p>
      </div>

      <figure className="rule-figure" data-reveal>
        <WasteToggle value={waste} onChange={setWaste} label="Residuo de la regla" />
        {groups.map((g) => (
          <div key={g.cls} className={`risk-group risk-${g.cls}`}>
            <p className="risk-head">
              <strong>{CLASS_TEXT[g.cls].title}</strong>
              <span className="muted">
                {" "}
                {g.items.length} ·{" "}
                <Tex>
                  {CLASS_TEXT[g.cls].rule.replace("≥", "\\ge").replace("≤", "\\le").replace("%", "\\%")}
                </Tex>
              </span>
            </p>
            <div className="gauges">
              {g.items.map((c) => (
                <Gauge key={c.id} c={c} cls={g.cls} />
              ))}
            </div>
          </div>
        ))}
        <figcaption>
          Cada círculo es un contenedor visto desde arriba, lleno hasta su lectura de las 06:00 y ordenado por
          su riesgo. Los opcionales entran solo si su desborde esperado paga el desvío.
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
