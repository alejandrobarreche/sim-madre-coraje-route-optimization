import type { DailyPlan } from "../contracts/types";
import { tripColor } from "../lib/format";
import { tokens } from "../styles/tokens";

const STEPS = ["0", "25", "50", "75", "100"] as const;

/** Leyenda del mapa: cada muestra es la marca que explica, y solo aparecen los viajes que hay hoy. */
export function Legend({ plan }: { plan: DailyPlan | null }) {
  return (
    <div className="legend">
      <span className="legend-group">
        Llenado
        <span className="ramp">
          {STEPS.map((s) => (
            <span key={s} style={{ background: tokens.color.fill[s] }} title={`${s} %`} />
          ))}
        </span>
        <span className="faint">0–100 %</span>
      </span>
      <span className="legend-group">
        <span className="ring" />
        Lleno
      </span>
      {plan?.trips.map((t) => (
        <span key={t.index} className="legend-group">
          <span className="line" style={{ background: tripColor(t.index) }} />
          Viaje {t.index}
        </span>
      ))}
    </div>
  );
}
