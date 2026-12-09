import type { DailyPlan } from "../contracts/types";
import { fmtClock, fmtDec2, fmtEuro2, fmtInt, fmtKg, fmtKm, planCost, planKg } from "../lib/format";

type Kpi = { label: string; value: string; unit?: string };

/** Indicadores del día: rótulo y cifra, sin notas al pie. */
export function Kpis({ plan }: { plan: DailyPlan | null }) {
  const k = plan?.kpis;
  const items: Kpi[] = [
    { label: "Contenedores", value: k ? fmtInt(k.n_containers) : "—" },
    { label: "Recogida", value: plan ? fmtKg(planKg(plan)) : "—", unit: "kg" },
    { label: "Recorrido", value: k ? fmtKm(k.km) : "—", unit: "km" },
    { label: "Vuelta a la base", value: k?.end_min != null ? fmtClock(k.end_min) : "—" },
    { label: "Coste", value: plan ? fmtEuro2(planCost(plan)) : "—" },
    { label: "Desbordes esperados", value: k ? fmtDec2(k.expected_overflows) : "—" },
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
        </div>
      ))}
    </dl>
  );
}
