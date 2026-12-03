import type { DailyPlan } from "../contracts/types";
import { fmtClock, fmtEuro, fmtNumber } from "../lib/format";

export function Kpis({ plan }: { plan: DailyPlan | null }) {
  const k = plan?.kpis;
  const items: [string, string][] = [
    ["Contenedores", k ? String(k.n_containers) : "—"],
    ["Kg", k ? fmtNumber(k.kg) : "—"],
    ["Km", k ? fmtNumber(k.km) : "—"],
    ["Hora de fin", k?.end_min != null ? fmtClock(k.end_min) : "—"],
    ["Coste", k ? fmtEuro(k.cost_eur) : "—"],
    ["Desbordes esperados", k ? fmtNumber(k.expected_overflows) : "—"],
  ];
  return (
    <section className="kpis" aria-label="Indicadores del día">
      {items.map(([label, value]) => (
        <div key={label} className="kpi">
          <span className="kpi-value">{value}</span>
          <span className="kpi-label">{label}</span>
        </div>
      ))}
      {!plan && (
        <p className="hint">Plan pendiente: aún no hay resultados del optimizador para esta vista.</p>
      )}
    </section>
  );
}
