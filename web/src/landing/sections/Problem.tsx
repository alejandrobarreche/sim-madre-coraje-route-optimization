import { useState } from "react";
import type { Network, Waste } from "../../contracts/types";
import { fmtEuro, fmtEuroPerKg, fmtInt, fmtKm, fmtNumber, fmtPct } from "../../lib/format";
import type { LandingMetrics } from "../data";
import { Assumption, WasteIcon, WasteToggle } from "../ui";

const ONE_IN: Record<number, string> = { 2: "dos", 3: "tres", 4: "cuatro", 5: "cinco", 6: "seis" };
const NAME: Record<Waste, string> = { TEX: "Ropa", ACE: "Aceite" };

/** Cien visitas como cien contenedores: primero las que lo encontraron desbordado, al final las casi vacías. */
function VisitGrid({ over, empty }: { over: number; empty: number }) {
  const cells = Array.from({ length: 100 }, (_, i) =>
    i < over ? "over" : i >= 100 - empty ? "empty" : "mid",
  );
  return (
    <svg className="visit-grid" viewBox="0 0 200 200" aria-hidden="true">
      {cells.map((tone, i) => {
        const x = (i % 10) * 20 + 3;
        const y = Math.floor(i / 10) * 20 + 3;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: rejilla fija de 100 celdas
          <g key={i} className={`visit-cell is-${tone}`} transform={`translate(${x} ${y})`}>
            <rect x="1" y="3" width="12" height="12" rx="2" />
            <rect x="0" y="0" width="14" height="2.4" rx="1" />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * El diagnóstico de las rutas fijas: cien visitas dibujadas por residuo (cuántas encontraron el contenedor
 * desbordado y cuántas casi vacío), las cifras del año debajo y lo que costó, ruta frente a desbordes.
 */
export function Diagnosis({ metrics }: { metrics: LandingMetrics | null }) {
  const year = metrics?.diagnosis?.year ?? 2025;
  const tex = metrics?.diagnosis?.by_waste.TEX;
  const oneIn = tex ? Math.round(1 / tex.overflow_rate) : null;
  const both = (["TEX", "ACE"] as const).map((w) => ({
    w,
    d: metrics?.diagnosis?.by_waste[w],
    f: metrics?.fixed_routes?.[w],
  }));
  const costMax = Math.max(...both.map((b) => (b.f ? b.f.cost_eur + b.f.overflow_cost_eur : 0)), 1);

  return (
    <section className="diagnosis tone-night" id="problema" aria-labelledby="diagnosis-title">
      <header className="section-head" data-reveal-group>
        <p className="eyebrow" data-reveal>
          El problema · las rutas fijas en {year}
        </p>
        <h2 id="diagnosis-title" className="heading heading-wide" data-reveal>
          {oneIn
            ? `Una de cada ${ONE_IN[oneIn] ?? oneIn} visitas de ropa encontró el contenedor desbordado`
            : "Las rutas fijas llegan tarde a unos contenedores y pronto a otros"}
        </h2>
        <p className="lead lead-wide" data-reveal>
          Hoy cada contenedor se vacía en una fecha fija: la ropa cada 14 días y el aceite cada 28. Cuando el
          camión llega, unos ya han rebosado y la ropa está en el suelo; otros siguen casi vacíos y la parada
          no sirve de nada.
        </p>
      </header>

      <div className="visits" data-reveal-group>
        {both.map(({ w, d, f }) => (
          <article key={w} className="visit-card" data-reveal>
            <h3 className="visit-title">
              <WasteIcon waste={w} />
              {NAME[w]}
              <span>{d ? `${fmtInt(d.visits)} visitas en ${year}` : ""}</span>
            </h3>
            <div className="visit-body">
              <VisitGrid
                over={d ? Math.round(d.overflow_rate * 100) : 0}
                empty={d ? Math.round(d.near_empty_rate * 100) : 0}
              />
              <ul className="visit-rates">
                <li className="is-over">
                  <strong>{d ? Math.round(d.overflow_rate * 100) : "—"}</strong>
                  <span>de cada 100 visitas, el contenedor ya estaba desbordado</span>
                </li>
                <li className="is-empty">
                  <strong>{d ? Math.round(d.near_empty_rate * 100) : "—"}</strong>
                  <span>de cada 100, estaba casi vacío y no hacía falta parar</span>
                </li>
              </ul>
            </div>
            <dl className="visit-facts">
              <div>
                <dt>Kilos recogidos</dt>
                <dd>{d ? `${fmtInt(d.kg_estimated)} kg` : "—"}</dd>
              </div>
              <div>
                <dt>Recorrido</dt>
                <dd>{f ? `${fmtKm(f.km)} km` : "—"}</dd>
              </div>
              <div>
                <dt>Coste por kilo</dt>
                <dd>{f ? fmtEuroPerKg(f.cost_per_kg_with_overflows_eur) : "—"}</dd>
              </div>
            </dl>
          </article>
        ))}
      </div>

      <div className="year-cost" data-reveal-group>
        <h3 className="heading-small" data-reveal>
          Lo que costó {year}
        </h3>
        {both.map(({ w, f }) => {
          if (!f) return null;
          const total = f.cost_eur + f.overflow_cost_eur;
          return (
            <div key={w} className="year-cost-row" data-reveal>
              <p className="year-cost-name">
                <WasteIcon waste={w} />
                {NAME[w]}
              </p>
              <div className="year-cost-bar" style={{ width: `${(total / costMax) * 100}%` }}>
                <span className="is-route" style={{ flexGrow: f.cost_eur }} />
                <span className="is-over" style={{ flexGrow: f.overflow_cost_eur }} />
              </div>
              <p className="year-cost-total">{fmtEuro(total)}</p>
              <p className="year-cost-split">
                <span className="dot is-route" /> Rutas (km y conductor) {fmtEuro(f.cost_eur)}
                <span className="dot is-over" /> Desbordes {fmtEuro(f.overflow_cost_eur)}, el{" "}
                {fmtPct(f.overflow_cost_eur / total)} del total
              </p>
            </div>
          );
        })}
        <p className="caption" data-reveal>
          Kilos con los pesos que faltan imputados (<Assumption id="S-08" />
          ); kilómetros de las rutas fijas reconstruidas (<Assumption id="S-13" />
          ).
        </p>
      </div>
    </section>
  );
}

/** Un contenedor de frente, lleno hasta `level` (1 = lleno); por encima de 1 rebosa por arriba. */
function Bin({ level, tone }: { level: number; tone: "over" | "mid" | "empty" }) {
  const h = 150;
  const fill = Math.min(level, 1) * h;
  return (
    <svg className={`bin is-${tone}`} viewBox="0 0 160 200" aria-hidden="true">
      {level > 1 && (
        <g className="bin-spill">
          <ellipse cx="80" cy="44" rx="58" ry="16" />
          <ellipse cx="54" cy="34" rx="22" ry="14" />
          <ellipse cx="102" cy="30" rx="20" ry="13" />
          <ellipse cx="146" cy="186" rx="12" ry="7" />
          <ellipse cx="14" cy="188" rx="10" ry="6" />
        </g>
      )}
      <rect className="bin-level" x="24" y={44 + h - fill} width="112" height={fill} rx="4" />
      <rect className="bin-body" x="20" y="40" width="120" height="156" rx="8" />
      <rect className="bin-lid" x="12" y="28" width="136" height="12" rx="4" />
    </svg>
  );
}

/** Por qué una política fija desborda y visita vacíos a la vez: tres contenedores el día que llega el camión. */
export function Why({ metrics, network }: { metrics: LandingMetrics | null; network: Network }) {
  const [waste, setWaste] = useState<Waste>("TEX");
  const h = metrics?.diagnosis?.heterogeneity?.[waste];
  const capacity = network.containers.find((c) => c.waste === waste)?.capacity_kg ?? 0;
  const period = h?.period_days ?? (waste === "TEX" ? 14 : 28);
  const median = h ? capacity / h.kg_per_day_median : 0;
  const bins = h
    ? [
        { key: "fast", title: "El que más rápido se llena", days: h.days_to_fill_min },
        { key: "median", title: "El contenedor típico", days: median },
        { key: "slow", title: "El que más despacio se llena", days: h.days_to_fill_max },
      ]
    : [];
  const word = waste === "TEX" ? "ropa" : "aceite";

  return (
    <section className="why sheet sheet-over" aria-labelledby="why-title">
      <header className="section-head" data-reveal-group>
        <p className="eyebrow" data-reveal>
          Por qué falla
        </p>
        <h2 id="why-title" className="heading heading-wide" data-reveal>
          El camión pasa cada {period} días, pero cada contenedor se llena a su ritmo
        </h2>
        <p className="lead lead-wide" data-reveal>
          Así están tres contenedores de {word} el día que llega el camión. Con la misma fecha para todos, el
          rápido lleva días rebosando y el lento apenas tiene nada.
        </p>
        <div data-reveal>
          <WasteToggle value={waste} onChange={setWaste} label="Residuo del ejemplo" />
        </div>
      </header>

      <div className="why-bins" data-reveal-group>
        {bins.map((b) => {
          const level = period / b.days;
          const tone = level > 1 ? "over" : level < 0.5 ? "empty" : "mid";
          const status =
            level > 1
              ? `Lleva ${fmtInt(period - b.days)} días desbordado`
              : `Está al ${fmtPct(level)} de su capacidad`;
          return (
            <figure key={b.key} className="why-bin" data-reveal>
              <Bin level={level} tone={tone} />
              <figcaption>
                <span className="why-bin-title">{b.title}</span>
                <span className="why-bin-days">Se llena en {fmtNumber(b.days)} días</span>
                <span className={`why-bin-status is-${tone}`}>{status}</span>
              </figcaption>
            </figure>
          );
        })}
      </div>

      {h && (
        <dl className="why-facts" data-reveal-group>
          <div className="is-over" data-reveal>
            <dt>{h.fast_containers} contenedores se llenan antes de que vuelva el camión</dt>
            <dd>
              <strong>{fmtPct(h.fast_share_of_overflows)}</strong> de todos los desbordes
            </dd>
          </div>
          <div className="is-empty" data-reveal>
            <dt>{h.slow_containers} tardan más del doble en llenarse</dt>
            <dd>
              <strong>
                {h.slow_share_of_near_empty >= 0.995 ? "Todas" : fmtPct(h.slow_share_of_near_empty)}
              </strong>{" "}
              las visitas a contenedores casi vacíos
            </dd>
          </div>
        </dl>
      )}
      <p className="caption why-note">
        Días que tarda cada contenedor en llenarse, estimados con el histórico de{" "}
        {metrics?.diagnosis?.year ?? 2025} (<Assumption id="S-09" />
        ). El típico es el de la mediana.
      </p>
    </section>
  );
}
