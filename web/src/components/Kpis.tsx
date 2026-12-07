import type { DailyPlan } from "../contracts/types";
import { fmtClock, fmtDay, fmtDec2, fmtEuro2, fmtInt, fmtKg, fmtKm, planCost, planKg } from "../lib/format";

type Kpi = { label: string; value: string; unit?: string; sub?: string };

/** Indicadores del día en una sola tarjeta dividida: valor grande, unidad pequeña, contexto en gris. */
export function Kpis({ plan }: { plan: DailyPlan | null }) {
  const k = plan?.kpis;
  const next = plan?.context?.next_opportunity;
  const items: Kpi[] = [
    {
      label: "Contenedores",
      value: k ? fmtInt(k.n_containers) : "—",
      sub: k ? `${plan.trips.length} viajes` : undefined,
    },
    { label: "Recogida prevista", value: plan ? fmtKg(planKg(plan)) : "—", unit: "kg" },
    { label: "Recorrido", value: k ? fmtKm(k.km) : "—", unit: "km" },
    {
      label: "Vuelta a la base",
      value: k?.end_min != null ? fmtClock(k.end_min) : "—",
      sub: k ? "descargado" : undefined,
    },
    {
      label: "Coste del día",
      value: plan ? fmtEuro2(planCost(plan)) : "—",
      sub: k ? `${fmtEuro2(k.route_cost_eur)} km + ${fmtEuro2(k.driver_cost_eur)} conductor` : undefined,
    },
    {
      label: "Desbordes esperados",
      value: k ? fmtDec2(k.expected_overflows) : "—",
      sub: next ? `antes del ${fmtDay(next)}` : undefined,
    },
  ];
  return (
    <dl className="kpis">
      {items.map((item) => (
        <div key={item.label} className="kpi">
          <dt>{item.label}</dt>
          <dd>
            <span className="kpi-value num">{item.value}</span>
            {item.unit && item.value !== "—" && <span className="unit"> {item.unit}</span>}
          </dd>
          {item.sub && <dd className="kpi-sub">{item.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}
