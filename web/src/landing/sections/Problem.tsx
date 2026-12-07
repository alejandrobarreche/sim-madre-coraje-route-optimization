import { useState } from "react";
import type { Network, Waste } from "../../contracts/types";
import { fmtEuro2, fmtEuroPerKg, fmtInt, fmtKm, fmtNumber, fmtPct } from "../../lib/format";
import type { LandingMetrics } from "../data";
import { WasteToggle } from "../ui";

const WASTE_NOUN = { TEX: "ropa", ACE: "aceite" } as const;

export function Intro({ metrics }: { metrics: LandingMetrics | null }) {
  const tex = metrics?.diagnosis?.by_waste.TEX;
  const oneIn = tex ? Math.round(1 / tex.overflow_rate) : null;
  return (
    <section className="intro" aria-label="El problema en una frase" data-reveal-group>
      <p className="statement" data-reveal>
        En {metrics?.diagnosis?.year ?? 2025},{" "}
        {oneIn ? `una de cada ${oneIn === 5 ? "cinco" : oneIn}` : "muchas"} visitas encontró el contenedor de
        ropa{" "}
        <img
          className="inline-thumb"
          src="./landing/clothing-bin-in-munich.jpg"
          alt=""
          width="1920"
          height="2880"
        />{" "}
        ya desbordado, mientras el camión paraba en otros casi vacíos{" "}
        <img
          className="inline-thumb"
          src="./landing/cooking-oil-recycling-container.jpg"
          alt=""
          width="1920"
          height="1440"
        />
        .
      </p>
    </section>
  );
}

export function Diagnosis({ metrics }: { metrics: LandingMetrics | null }) {
  const [waste, setWaste] = useState<Waste>("TEX");
  const diag = metrics?.diagnosis?.by_waste[waste];
  const fixed = metrics?.fixed_routes?.[waste];
  const year = metrics?.diagnosis?.year ?? 2025;
  const both = (["TEX", "ACE"] as const).map((w) => ({
    w,
    d: metrics?.diagnosis?.by_waste[w],
    f: metrics?.fixed_routes?.[w],
  }));
  const rows: { label: string; get: (d: (typeof both)[number]) => string }[] = [
    { label: "Visitas", get: ({ d }) => (d ? fmtInt(d.visits) : "—") },
    { label: "Días de ruta", get: ({ d }) => (d ? fmtInt(d.route_days) : "—") },
    {
      label: "kg recogidos (con los pesos que faltan imputados, S-08)",
      get: ({ d }) => (d ? fmtInt(d.kg_estimated) : "—"),
    },
    {
      label: "Visitas a contenedores casi vacíos",
      get: ({ d }) => (d ? `${fmtPct(d.near_empty_rate, 1)} (${fmtInt(d.near_empty_visits)})` : "—"),
    },
    {
      label: "Visitas con el contenedor desbordado",
      get: ({ d }) => (d ? `${fmtPct(d.overflow_rate, 1)} (${fmtInt(d.overflow_visits)})` : "—"),
    },
    { label: "km de las rutas fijas (S-13)", get: ({ f }) => (f ? fmtKm(f.km) : "—") },
    { label: "Coste de rutas: km y conductor", get: ({ f }) => (f ? fmtEuro2(f.cost_eur) : "—") },
    { label: "Coste de los desbordes", get: ({ f }) => (f ? fmtEuro2(f.overflow_cost_eur) : "—") },
    { label: "Coste por kg recogido", get: ({ f }) => (f ? fmtEuroPerKg(f.cost_per_kg_eur) : "—") },
    {
      label: "Coste por kg con los desbordes",
      get: ({ f }) => (f ? fmtEuroPerKg(f.cost_per_kg_with_overflows_eur) : "—"),
    },
  ];

  return (
    <section className="diagnosis" id="problema" aria-labelledby="diagnosis-title" data-reveal-group>
      <div className="tiles">
        <div className="tile tile-a" data-reveal>
          <p className="figure">{diag ? fmtPct(diag.overflow_rate, 1) : "—"}</p>
          <p className="tile-caption">
            de las {diag ? fmtInt(diag.visits) : "—"} visitas de {WASTE_NOUN[waste]} de {year} encontraron el
            contenedor desbordado.
          </p>
        </div>
        <div className="tile-notch">
          <h2 id="diagnosis-title" className="heading-small" data-reveal>
            El diagnóstico de {year}
          </h2>
        </div>
        <div className="tile tile-b" data-reveal>
          <p className="figure">{fixed ? fmtEuroPerKg(fixed.cost_per_kg_with_overflows_eur) : "—"}</p>
          <p className="tile-caption">
            cuesta cada kg de {WASTE_NOUN[waste]} sumando los desbordes. La ruta sola cuesta{" "}
            {fixed ? fmtEuroPerKg(fixed.cost_per_kg_eur) : "—"}.
          </p>
        </div>
        <div className="tile tile-c" data-reveal>
          <p className="figure">{diag ? fmtPct(diag.near_empty_rate, 1) : "—"}</p>
          <p className="tile-caption">de las visitas, a contenedores casi vacíos.</p>
        </div>
        <div className="tile-toggle" data-reveal>
          <WasteToggle value={waste} onChange={setWaste} label="Residuo del diagnóstico" />
        </div>
      </div>

      <div className="table-wrap" data-reveal>
        <table className="data-table">
          <caption>Las rutas fijas en {year}, por residuo</caption>
          <thead>
            <tr>
              <th scope="col">Concepto</th>
              <th scope="col" className="num">
                Ropa
              </th>
              <th scope="col" className="num">
                Aceite
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                {both.map((b) => (
                  <td key={b.w} className="num">
                    {row.get(b)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const DAY_MIN = 4;
const DAY_MAX = 120;
const xLog = (days: number, width: number) =>
  (Math.log(days / DAY_MIN) / Math.log(DAY_MAX / DAY_MIN)) * width;

/** Por qué una política fija desborda y visita vacíos a la vez: el rango de días que tarda cada contenedor en llenarse. */
export function Why({ metrics, network }: { metrics: LandingMetrics | null; network: Network }) {
  const het = metrics?.diagnosis?.heterogeneity;
  const capacity = (w: Waste) => network.containers.find((c) => c.waste === w)?.capacity_kg ?? 0;
  const tex = het?.TEX;
  const width = 700;
  const rowH = 204;
  const ticks = [5, 7, 14, 28, 56, 100];
  const rows = (["TEX", "ACE"] as const).filter((w) => het?.[w]);

  return (
    <section className="why" aria-labelledby="why-title" data-reveal-group>
      <div className="why-text">
        <h2 id="why-title" className="heading" data-reveal>
          Por qué falla la ruta fija
        </h2>
        <p data-reveal>
          La ruta fija pasa por todos los contenedores de ropa cada {tex?.period_days ?? 14} días, pero no se
          llenan igual: el más rápido tarda {tex ? fmtNumber(tex.days_to_fill_min) : "—"} días y el más lento,{" "}
          {tex ? fmtNumber(tex.days_to_fill_max) : "—"}. Entre ellos hay un factor de{" "}
          {tex ? fmtNumber(tex.kg_per_day_ratio) : "—"} en kilos al día.
        </p>
        <p data-reveal>
          Los {tex?.fast_containers ?? "—"} que se llenan antes de que vuelva el camión dan el{" "}
          {tex ? fmtPct(tex.fast_share_of_overflows) : "—"} de los desbordes. Los{" "}
          {tex?.slow_containers ?? "—"} que tardan más del doble explican{" "}
          {tex && tex.slow_share_of_near_empty >= 0.995
            ? "todas"
            : tex
              ? fmtPct(tex.slow_share_of_near_empty)
              : "—"}{" "}
          las visitas a contenedores casi vacíos. Un mismo calendario no puede servir a los dos.
        </p>
      </div>

      <figure className="why-chart" data-reveal>
        <svg
          viewBox={`-12 -8 ${width + 24} ${rows.length * rowH + 44}`}
          role="img"
          aria-labelledby="why-chart-title"
        >
          <title id="why-chart-title">
            Días que tarda un contenedor en llenarse, del más rápido al más lento, frente a la frecuencia de
            la ruta fija
          </title>
          {ticks.map((t) => (
            <text
              key={t}
              x={xLog(t, width)}
              y={rows.length * rowH + 28}
              className="chart-tick"
              textAnchor="middle"
            >
              {t} d
            </text>
          ))}
          {rows.map((w, row) => {
            const h = het?.[w];
            if (!h) return null;
            const top = row * rowH + 18;
            const y = top + 62;
            const period = h.period_days;
            const median = capacity(w) / h.kg_per_day_median;
            return (
              <g key={w}>
                <text x={0} y={top} className="chart-label">
                  {w === "TEX" ? "Ropa" : "Aceite"}
                  <tspan className="chart-note" dx={10}>
                    {h.containers} contenedores, pasa cada {period} días
                  </tspan>
                </text>
                <rect
                  x={xLog(h.days_to_fill_min, width)}
                  y={y - 24}
                  width={xLog(period, width) - xLog(h.days_to_fill_min, width)}
                  height={48}
                  className="zone-fast"
                />
                <rect
                  x={xLog(2 * period, width)}
                  y={y - 24}
                  width={xLog(h.days_to_fill_max, width) - xLog(2 * period, width)}
                  height={48}
                  className="zone-slow"
                />
                <rect
                  x={xLog(h.days_to_fill_min, width)}
                  y={y - 3}
                  width={xLog(h.days_to_fill_max, width) - xLog(h.days_to_fill_min, width)}
                  height={6}
                  className="range"
                />
                <rect x={xLog(period, width) - 2} y={y - 32} width={4} height={64} className="period" />
                <circle cx={xLog(median, width)} cy={y} r={10} className="median" />
                <text x={xLog(h.days_to_fill_min, width)} y={y + 50} className="chart-note">
                  {h.fast_containers} se desbordan antes de que pase
                </text>
                <text
                  x={xLog(h.days_to_fill_max, width)}
                  y={y + 50}
                  dy="1.5em"
                  className="chart-note"
                  textAnchor="end"
                >
                  {h.slow_containers} llegan por debajo de la mitad
                </text>
              </g>
            );
          })}
        </svg>
        <figcaption>
          Días que tarda cada contenedor en llenarse en {metrics?.diagnosis?.year ?? 2025} (S-09), en escala
          logarítmica. El punto es el contenedor mediano.
        </figcaption>
      </figure>
    </section>
  );
}
