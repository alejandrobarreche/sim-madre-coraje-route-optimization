import type { ReactNode } from "react";

/**
 * Piezas de un dashboard incrustado en la portada, con el mismo lenguaje que la app: una hoja blanca con
 * barra de título, indicadores separados por líneas finas y tarjetas con su cabecera. Lleva su propia
 * paleta clara, así que se ve igual sobre una sección clara que sobre una en negro de noche.
 */
export function Dash(props: {
  title: string;
  meta?: string;
  controls?: ReactNode;
  /** oscuro: cristal sobre el negro de noche de la sección; si no, cristal claro */
  dark?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={props.dark ? "db db-dark" : "db db-glass"} data-reveal>
      <header className="db-bar">
        <div className="db-bar-text">
          <p className="db-title">{props.title}</p>
          {props.meta && <p className="db-meta">{props.meta}</p>}
        </div>
        {props.controls}
      </header>
      <div className="db-body">{props.children}</div>
    </div>
  );
}

export type DashKpi = { label: string; value: string; unit?: string; sub?: string; tone?: "accent" | "ice" };

export function DashKpis({ items }: { items: DashKpi[] }) {
  return (
    <dl className="db-kpis">
      {items.map((k) => (
        <div key={k.label} className={k.tone ? `db-kpi is-${k.tone}` : "db-kpi"}>
          <dt>{k.label}</dt>
          <dd className="db-kpi-value">
            {k.value}
            {k.unit && k.value !== "—" && <span className="db-unit"> {k.unit}</span>}
          </dd>
          {k.sub && <dd className="db-kpi-sub">{k.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function DashCard(props: { title: string; meta?: string; className?: string; children: ReactNode }) {
  return (
    <section className={props.className ? `db-card ${props.className}` : "db-card"}>
      <header className="db-card-head">
        <h3>{props.title}</h3>
        {props.meta && <p>{props.meta}</p>}
      </header>
      {props.children}
    </section>
  );
}

export type Segment = { key: string; value: number; tone: string; label?: string };

/** Barra apilada horizontal: cada tramo mide su valor sobre `max`; la etiqueta va dentro si el tramo es ancho. */
export function StackBar({ segments, max, total }: { segments: Segment[]; max: number; total?: string }) {
  // con la etiqueta a partir del 15 % del ancho cabe una cifra como «8.182 €» o «19,6 %»
  return (
    <div className="db-stack">
      <div className="db-stack-track">
        {segments.map((s) => {
          const pct = max > 0 ? (s.value / max) * 100 : 0;
          return (
            <span key={s.key} className={`db-seg db-${s.tone}`} style={{ width: `${pct}%` }}>
              {s.label && pct >= 15 ? <span>{s.label}</span> : null}
            </span>
          );
        })}
      </div>
      {total && <span className="db-stack-total">{total}</span>}
    </div>
  );
}

export function DashLegend({ items }: { items: { tone: string; label: string }[] }) {
  return (
    <ul className="db-legend">
      {items.map((i) => (
        <li key={i.label}>
          <span className={`db-dot db-${i.tone}`} /> {i.label}
        </li>
      ))}
    </ul>
  );
}
