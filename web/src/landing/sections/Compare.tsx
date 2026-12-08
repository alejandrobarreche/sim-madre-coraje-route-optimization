import { useState } from "react";
import type { DailyPlan, ScenarioResult, Waste } from "../../contracts/types";
import { fmtDay, fmtDec2, fmtEuro2, fmtInt, fmtKm, fmtNumber } from "../../lib/format";
import { Dash, DashCard, type DashKpi, DashKpis, DashLegend, StackBar } from "../Dash";
import { type DayCost, fixedDayCost, type LandingMetrics, planDayCost } from "../data";
import { WasteToggle } from "../ui";

type Column = {
  key: string;
  label: string;
  when: string;
  cost: DayCost | null;
  containers: string;
  km: string;
  overflows: string;
};

const fromPlan = (plan: DailyPlan | null) => ({
  containers: plan ? fmtInt(plan.kpis.n_containers) : "—",
  km: plan ? fmtKm(plan.kpis.km) : "—",
  overflows: plan ? fmtDec2(plan.kpis.expected_overflows) : "—",
});

/**
 * El mismo día con las tres políticas como un panel de la app: indicadores, el coste del día en barras con
 * la misma escala (ruta frente a desbordes) y la tabla con el detalle.
 */
export function Compare(props: {
  metrics: LandingMetrics | null;
  s1: Record<Waste, ScenarioResult | null>;
  s2: Record<Waste, ScenarioResult | null>;
}) {
  const [waste, setWaste] = useState<Waste>("TEX");
  const { metrics } = props;
  const year = metrics?.fixed_routes?.year ?? 2025;
  const plan1 = props.s1[waste]?.plan ?? null;
  const plan2 = props.s2[waste]?.plan ?? null;
  const fixed = fixedDayCost(metrics, waste);
  const s1 = planDayCost(metrics, plan1, waste);
  const s2 = planDayCost(metrics, plan2, waste);
  const diag = metrics?.diagnosis?.by_waste[waste];
  const routes = metrics?.fixed_routes?.[waste];
  const days = routes?.route_days;
  const date = fmtDay(plan1?.date ?? "2026-11-23");
  const saving = (c: DayCost | null) => (fixed && c ? fixed.total - c.total : null);

  const columns: Column[] = [
    {
      key: "fixed",
      label: "Rutas fijas",
      when: `día medio de ${year}`,
      cost: fixed,
      containers: diag && days ? fmtNumber(diag.visits / days) : "—",
      km: routes ? fmtKm(routes.km_per_day) : "—",
      overflows: diag && days ? fmtDec2(diag.overflow_visits / days) : "—",
    },
    { key: "s2", label: "Sin sensores", when: date, cost: s2, ...fromPlan(plan2) },
    { key: "s1", label: "Con sensores", when: date, cost: s1, ...fromPlan(plan1) },
  ];
  const max = Math.max(...columns.map((c) => c.cost?.total ?? 0), 1);
  const s1Saving = saving(s1);
  const s2Saving = saving(s2);

  const kpis: DashKpi[] = [
    {
      label: "Con sensores",
      value: s1 ? fmtEuro2(s1.total) : "—",
      sub: s1Saving !== null ? `${fmtEuro2(s1Saving)} menos que las rutas fijas` : undefined,
      tone: "accent",
    },
    {
      label: "Sin sensores",
      value: s2 ? fmtEuro2(s2.total) : "—",
      sub: s2Saving !== null ? `${fmtEuro2(s2Saving)} menos que las rutas fijas` : "en curso",
    },
    { label: "Rutas fijas", value: fixed ? fmtEuro2(fixed.total) : "—", sub: `día medio de ${year}` },
    {
      label: "Desbordes esperados",
      value: plan1 ? fmtDec2(plan1.kpis.expected_overflows) : "—",
      sub: diag && days ? `con sensores, frente a ${fmtDec2(diag.overflow_visits / days)} al día` : undefined,
    },
    {
      label: "Contenedores visitados",
      value: plan1 ? fmtInt(plan1.kpis.n_containers) : "—",
      sub: diag && days ? `con sensores, frente a ${fmtNumber(diag.visits / days)} de media` : undefined,
    },
    {
      label: "Recorrido",
      value: plan1 ? fmtKm(plan1.kpis.km) : "—",
      unit: "km",
      sub: routes ? `con sensores, frente a ${fmtKm(routes.km_per_day)} de media` : undefined,
    },
  ];

  const rows: { label: string; get: (c: Column) => string; strong?: boolean }[] = [
    { label: "Contenedores visitados", get: (c) => c.containers },
    { label: "Recorrido (km)", get: (c) => c.km },
    { label: "Coste de ruta", get: (c) => (c.cost ? fmtEuro2(c.cost.route) : "—") },
    { label: "Desbordes", get: (c) => c.overflows },
    { label: "Coste de los desbordes", get: (c) => (c.cost ? fmtEuro2(c.cost.overflow) : "—") },
    { label: "Coste del día", get: (c) => (c.cost ? fmtEuro2(c.cost.total) : "—"), strong: true },
  ];

  return (
    <section
      className="compare sheet sheet-over"
      id="comparar"
      aria-labelledby="compare-title"
      data-reveal-group
    >
      <div className="dash-head">
        <div>
          <p className="eyebrow" data-reveal>
            Sensores sí o no
          </p>
          <h2 id="compare-title" className="heading" data-reveal>
            ¿Compensa sensorizar?
          </h2>
        </div>
        <p className="lead" data-reveal>
          {s1Saving !== null && plan1 && routes
            ? `Con sensores, el vehículo hace ${fmtKm(plan1.kpis.km)} km frente a ${fmtKm(routes.km_per_day)} de media${plan1.kpis.km > routes.km_per_day ? ", pero" : " y"} evita casi todos los desbordes: el día cuesta ${fmtEuro2(s1Saving)} menos.`
            : "El mismo día con sensores, sin sensores y con las rutas fijas que se quieren sustituir."}
        </p>
      </div>

      <Dash
        title={`Un día de recogida · ${date}`}
        meta={`Frente al día medio de las rutas fijas de ${year}`}
        controls={<WasteToggle value={waste} onChange={setWaste} label="Residuo de la comparación" />}
      >
        <DashKpis items={kpis} />
        <div className="db-grid">
          <DashCard title="Coste del día" meta="€, misma escala">
            <div className="db-rows db-rows-wide">
              {columns.map((c) => (
                <div key={c.key} className="db-row">
                  <p className="db-row-label">
                    {c.label}
                    <span>{c.when}</span>
                  </p>
                  <StackBar
                    max={max}
                    total={c.cost ? fmtEuro2(c.cost.total) : "En curso"}
                    segments={
                      c.cost
                        ? [
                            {
                              key: "route",
                              value: c.cost.route,
                              tone: c.key === "s1" ? "ink" : "faint",
                              label: fmtEuro2(c.cost.route),
                            },
                            {
                              key: "over",
                              value: c.cost.overflow,
                              tone: "accent",
                              label: fmtEuro2(c.cost.overflow),
                            },
                          ]
                        : []
                    }
                  />
                </div>
              ))}
            </div>
            <DashLegend
              items={[
                { tone: "faint", label: "Ruta: km y conductor" },
                { tone: "accent", label: "Desbordes" },
              ]}
            />
          </DashCard>
          <DashCard title="Detalle del día">
            <table className="db-table">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="visually-hidden">Indicador</span>
                  </th>
                  {columns.map((c) => (
                    <th key={c.key} scope="col" className={c.key === "s1" ? "num is-ours" : "num"}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label} className={r.strong ? "is-strong" : undefined}>
                    <th scope="row">{r.label}</th>
                    {columns.map((c) => (
                      <td key={c.key} className={c.key === "s1" ? "num is-ours" : "num"}>
                        {r.get(c)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </DashCard>
        </div>
      </Dash>
    </section>
  );
}
