import { useState } from "react";
import type { Network, Waste } from "../../contracts/types";
import { fmtEuro2, fmtEuroPerKg, fmtInt, fmtKm, fmtNumber, fmtPct } from "../../lib/format";
import { Dash, DashCard, type DashKpi, DashKpis, DashLegend, StackBar } from "../Dash";
import type { LandingMetrics } from "../data";
import { WasteToggle } from "../ui";

const ONE_IN: Record<number, string> = { 2: "dos", 3: "tres", 4: "cuatro", 5: "cinco", 6: "seis" };

/**
 * El diagnóstico de las rutas fijas como un panel de la app: indicadores del residuo elegido, cómo se
 * encontró el contenedor al llegar y cuánto costó el año, ruta frente a desbordes.
 */
export function Diagnosis({ metrics }: { metrics: LandingMetrics | null }) {
  const [waste, setWaste] = useState<Waste>("TEX");
  const year = metrics?.diagnosis?.year ?? 2025;
  const d = metrics?.diagnosis?.by_waste[waste];
  const f = metrics?.fixed_routes?.[waste];
  const both = (["TEX", "ACE"] as const).map((w) => ({
    w,
    name: w === "TEX" ? "Ropa" : "Aceite",
    d: metrics?.diagnosis?.by_waste[w],
    f: metrics?.fixed_routes?.[w],
  }));
  const tex = metrics?.diagnosis?.by_waste.TEX;
  const oneIn = tex ? Math.round(1 / tex.overflow_rate) : null;
  const visits = both.reduce((n, b) => n + (b.d?.visits ?? 0), 0);
  const costMax = Math.max(...both.map((b) => (b.f ? b.f.cost_eur + b.f.overflow_cost_eur : 0)), 1);

  const kpis: DashKpi[] = [
    {
      label: "Visitas",
      value: d ? fmtInt(d.visits) : "—",
      sub: d ? `en ${fmtInt(d.route_days)} días de ruta` : undefined,
    },
    {
      label: "Contenedor desbordado",
      value: d ? fmtPct(d.overflow_rate, 1) : "—",
      sub: d ? `${fmtInt(d.overflow_visits)} visitas` : undefined,
      tone: "accent",
    },
    {
      label: "Contenedor casi vacío",
      value: d ? fmtPct(d.near_empty_rate, 1) : "—",
      sub: d ? `${fmtInt(d.near_empty_visits)} visitas que no hacían falta` : undefined,
      tone: "ice",
    },
    {
      label: "Recogido",
      value: d ? fmtInt(d.kg_estimated) : "—",
      unit: "kg",
      sub: "con los pesos que faltan imputados (S-08)",
    },
    { label: "Recorrido", value: f ? fmtKm(f.km) : "—", unit: "km", sub: "rutas fijas reconstruidas (S-13)" },
    {
      label: "Coste por kg",
      value: f ? fmtEuroPerKg(f.cost_per_kg_with_overflows_eur) : "—",
      sub: f ? `${fmtEuroPerKg(f.cost_per_kg_eur)} solo la ruta` : undefined,
    },
  ];

  return (
    <section
      className="diagnosis tone-night"
      id="problema"
      aria-labelledby="diagnosis-title"
      data-reveal-group
    >
      <div className="dash-head">
        <div>
          <p className="eyebrow" data-reveal>
            El problema
          </p>
          <h2 id="diagnosis-title" className="heading" data-reveal>
            El diagnóstico de {year}
          </h2>
        </div>
        <p className="lead" data-reveal>
          Con las rutas fijas, {oneIn ? `una de cada ${ONE_IN[oneIn] ?? oneIn}` : "muchas"} visitas de ropa
          encontró el contenedor ya desbordado, mientras el camión paraba en otros casi vacíos.
        </p>
      </div>

      <Dash
        dark
        title={`Rutas fijas · ${year}`}
        meta={`Histórico de recogidas · ${fmtInt(visits)} visitas`}
        controls={<WasteToggle value={waste} onChange={setWaste} label="Residuo del diagnóstico" />}
      >
        <div className="db-split">
          <DashKpis items={kpis} />
          <div className="db-stackcards">
            <DashCard title="Cómo estaba el contenedor al llegar" meta="% de las visitas">
              <div className="db-rows">
                {both.map((b) => (
                  <div key={b.w} className="db-row">
                    <p className="db-row-label">{b.name}</p>
                    <StackBar
                      max={1}
                      segments={[
                        {
                          key: "over",
                          value: b.d?.overflow_rate ?? 0,
                          tone: "accent",
                          label: b.d ? fmtPct(b.d.overflow_rate, 1) : undefined,
                        },
                        {
                          key: "mid",
                          value: b.d ? 1 - b.d.overflow_rate - b.d.near_empty_rate : 0,
                          tone: "mid",
                        },
                        {
                          key: "empty",
                          value: b.d?.near_empty_rate ?? 0,
                          tone: "ice",
                          label: b.d ? fmtPct(b.d.near_empty_rate, 1) : undefined,
                        },
                      ]}
                    />
                  </div>
                ))}
              </div>
              <DashLegend
                items={[
                  { tone: "accent", label: "Desbordado" },
                  { tone: "mid", label: "Medio o lleno" },
                  { tone: "ice", label: "Casi vacío" },
                ]}
              />
            </DashCard>
            <DashCard title="Lo que costó el año" meta="€ en 2025">
              <div className="db-rows">
                {both.map((b) => (
                  <div key={b.w} className="db-row">
                    <p className="db-row-label">{b.name}</p>
                    <StackBar
                      max={costMax}
                      total={b.f ? fmtEuro2(b.f.cost_eur + b.f.overflow_cost_eur) : "—"}
                      segments={[
                        {
                          key: "route",
                          value: b.f?.cost_eur ?? 0,
                          tone: "ink",
                          label: b.f ? `${fmtInt(b.f.cost_eur)} €` : undefined,
                        },
                        {
                          key: "over",
                          value: b.f?.overflow_cost_eur ?? 0,
                          tone: "accent",
                          label: b.f ? `${fmtInt(b.f.overflow_cost_eur)} €` : undefined,
                        },
                      ]}
                    />
                  </div>
                ))}
              </div>
              <DashLegend
                items={[
                  { tone: "ink", label: "Ruta: km y conductor" },
                  { tone: "accent", label: "Desbordes" },
                ]}
              />
            </DashCard>
          </div>
        </div>
      </Dash>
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
    <section className="why sheet sheet-over" aria-labelledby="why-title" data-reveal-group>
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
