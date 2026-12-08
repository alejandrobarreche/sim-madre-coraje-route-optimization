import { useState } from "react";
import type { ScenarioResult, Waste } from "../../contracts/types";
import { fmtDay, fmtDec2, fmtEuro2, fmtKm, fmtNumber } from "../../lib/format";
import { type DayCost, fixedDayCost, type LandingMetrics, planDayCost } from "../data";
import { WasteToggle } from "../ui";

type Row = { key: string; label: string; when: string; cost: DayCost | null; ours?: boolean };

/**
 * El coste de un día con las tres políticas, en barras con la misma escala: lo que cuesta la ruta (km y
 * conductor) y lo que cuestan los desbordes. Debajo, las dos cifras que explican la diferencia.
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
  const saving = fixed && s1 ? fixed.total - s1.total : null;

  const rows: Row[] = [
    { key: "fixed", label: "Rutas fijas", when: `día medio de ${year}`, cost: fixed },
    { key: "s2", label: "Sin sensores", when: date, cost: s2 },
    { key: "s1", label: "Con sensores", when: date, cost: s1, ours: true },
  ];
  const max = Math.max(...rows.map((r) => r.cost?.total ?? 0), 1);
  const pct = (v: number) => `${(v / max) * 100}%`;

  return (
    <section
      className="compare sheet sheet-over"
      id="comparar"
      aria-labelledby="compare-title"
      data-reveal-group
    >
      <div className="section-head">
        <p className="eyebrow" data-reveal>
          Sensores sí o no
        </p>
        <h2 id="compare-title" className="heading" data-reveal>
          ¿Compensa sensorizar?
        </h2>
        <p className="lead" data-reveal>
          {saving !== null && plan1 && routes
            ? `Con sensores, el vehículo hace ${fmtKm(plan1.kpis.km)} km frente a ${fmtKm(routes.km_per_day)} de media${plan1.kpis.km > routes.km_per_day ? ", pero" : " y"} evita casi todos los desbordes: el día cuesta ${fmtEuro2(saving)} menos.`
            : "El mismo día con sensores, sin sensores y con las rutas fijas que se quieren sustituir."}
        </p>
        <div className="compare-toggle" data-reveal>
          <WasteToggle value={waste} onChange={setWaste} label="Residuo de la comparación" />
        </div>
      </div>

      <div className="compare-body">
        <figure className="cost-chart" data-reveal>
          <figcaption className="cost-legend">
            <span>
              <span className="swatch swatch-ink" /> Ruta: km y conductor
            </span>
            <span>
              <span className="swatch swatch-accent" /> Desbordes
            </span>
          </figcaption>
          <ul className="cost-rows">
            {rows.map((r) => (
              <li key={r.key} className={r.ours ? "cost-row is-ours" : "cost-row"}>
                <p className="cost-name">
                  <strong>{r.label}</strong> <span>{r.when}</span>
                </p>
                <div className="cost-bar">
                  {r.cost ? (
                    <>
                      <span className="cost-route" style={{ width: pct(r.cost.route) }} />
                      <span className="cost-over" style={{ width: pct(r.cost.overflow) }} />
                      <span className="cost-total">{fmtEuro2(r.cost.total)}</span>
                    </>
                  ) : (
                    <span className="cost-total is-pending">En curso</span>
                  )}
                </div>
                <p className="cost-split">
                  {r.cost
                    ? `${fmtEuro2(r.cost.route)} de ruta · ${fmtEuro2(r.cost.overflow)} de desbordes${r.key === "fixed" ? "" : " esperados"}`
                    : "Cuando esté el modelo de estimación"}
                </p>
              </li>
            ))}
          </ul>
        </figure>

        <dl className="compare-stats" data-reveal>
          <div>
            <dt>Desbordes esperados</dt>
            <dd>
              <b>{plan1 ? fmtDec2(plan1.kpis.expected_overflows) : "—"}</b> frente a{" "}
              {diag && days ? fmtDec2(diag.overflow_visits / days) : "—"} al día con las rutas fijas de {year}
            </dd>
          </div>
          <div>
            <dt>Contenedores visitados</dt>
            <dd>
              <b>{plan1 ? plan1.kpis.n_containers : "—"}</b> frente a{" "}
              {diag && days ? fmtNumber(diag.visits / days) : "—"} de media: los que lo necesitan, no los que
              tocan
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
