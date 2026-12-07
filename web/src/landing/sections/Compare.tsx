import { useState } from "react";
import type { ScenarioResult, Waste } from "../../contracts/types";
import { fmtDay, fmtDec2, fmtEuro2, fmtKm, fmtNumber } from "../../lib/format";
import { fixedDayCost, type LandingMetrics, planDayCost } from "../data";
import { WasteToggle } from "../ui";

export function Compare(props: {
  metrics: LandingMetrics | null;
  s1: Record<Waste, ScenarioResult | null>;
  s2: Record<Waste, ScenarioResult | null>;
}) {
  const [waste, setWaste] = useState<Waste>("TEX");
  const { metrics } = props;
  const year = metrics?.fixed_routes?.year ?? 2025;
  const fixed = fixedDayCost(metrics, waste);
  const plan1 = props.s1[waste]?.plan ?? null;
  const plan2 = props.s2[waste]?.plan ?? null;
  const s1 = planDayCost(metrics, plan1, waste);
  const s2 = planDayCost(metrics, plan2, waste);
  const diag = metrics?.diagnosis?.by_waste[waste];
  const routes = metrics?.fixed_routes?.[waste];
  const days = routes?.route_days;
  const date = plan1?.date ?? "2026-11-23";
  const saving = fixed && s1 ? fixed.total - s1.total : null;

  return (
    <section className="compare" id="comparar" aria-labelledby="compare-title" data-reveal-group>
      <div className="board">
        <div className="board-tile board-head" data-reveal>
          <div className="board-head-top">
            <h2 id="compare-title" className="heading">
              ¿Compensa sensorizar?
            </h2>
            <WasteToggle value={waste} onChange={setWaste} label="Residuo de la comparación" />
          </div>
          <p>
            {saving !== null && plan1 && routes
              ? `Con sensores, el vehículo hace ${fmtKm(plan1.kpis.km)} km frente a ${fmtKm(routes.km_per_day)} de media${plan1.kpis.km > routes.km_per_day ? ", pero" : " y"} evita casi todos los desbordes: el día cuesta ${fmtEuro2(saving)} menos.`
              : "El mismo día con sensores, sin sensores y con las rutas fijas que se quieren sustituir."}
          </p>
        </div>
        <div className="board-tile" data-reveal>
          <p className="board-figure">{fixed ? fmtEuro2(fixed.total) : "—"}</p>
          <p className="board-note">
            <strong className="board-label">Rutas fijas · día medio de {year}.</strong>{" "}
            {fixed ? `${fmtEuro2(fixed.route)} de ruta y ${fmtEuro2(fixed.overflow)} de desbordes` : ""}
          </p>
        </div>
        <div className="board-tile board-tile-accent" data-reveal>
          <p className="board-figure">{s1 ? fmtEuro2(s1.total) : "—"}</p>
          <p className="board-note">
            <strong className="board-label">Con sensores · {fmtDay(date)}.</strong>{" "}
            {s1 ? `${fmtEuro2(s1.route)} de ruta y ${fmtEuro2(s1.overflow)} de desbordes esperados` : ""}
          </p>
        </div>
        <div className="board-tile" data-reveal>
          <p className="board-figure">{s2 ? fmtEuro2(s2.total) : "En curso"}</p>
          <p className="board-note">
            <strong className="board-label">Sin sensores · {fmtDay(date)}.</strong>{" "}
            {s2
              ? `${fmtEuro2(s2.route)} de ruta y ${fmtEuro2(s2.overflow)} de desbordes esperados`
              : "Cuando esté el modelo de estimación"}
          </p>
        </div>
        <div className="board-tile" data-reveal>
          <p className="board-figure">{plan1 ? fmtDec2(plan1.kpis.expected_overflows) : "—"}</p>
          <p className="board-note">
            <strong className="board-label">Desbordes esperados · {fmtDay(date)}.</strong> Frente a{" "}
            {diag && days ? fmtDec2(diag.overflow_visits / days) : "—"} desbordes al día con las rutas fijas
            de {year}.
          </p>
        </div>
        <div className="board-tile board-tile-wide" data-reveal>
          <p className="board-figure">{plan1 ? plan1.kpis.n_containers : "—"}</p>
          <p className="board-note">
            <strong className="board-label">Contenedores visitados · {fmtDay(date)}.</strong> Frente a{" "}
            {diag && days ? fmtNumber(diag.visits / days) : "—"} de media en {year}: se visitan los que lo
            necesitan, no los que tocan.
          </p>
        </div>
        <div className="board-tile board-tile-wide" data-reveal>
          <p className="board-figure">En curso</p>
          <p className="board-note">
            <strong className="board-label">El año completo.</strong> Rutas, desbordes y sensores proyectados
            a un año, y qué contenedores sensorizar primero.
          </p>
        </div>
      </div>
    </section>
  );
}
