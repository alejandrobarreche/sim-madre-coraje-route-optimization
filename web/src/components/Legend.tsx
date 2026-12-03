import { tokens } from "../styles/tokens";

const STEPS = ["0", "25", "50", "75", "100"] as const;

export function Legend() {
  return (
    <section className="legend" aria-label="Leyenda">
      <span>Llenado</span>
      {STEPS.map((s) => (
        <span key={s} className="swatch" style={{ background: tokens.color.fill[s] }} title={`≥ ${s} %`} />
      ))}
      <span className="swatch ring" title="Riesgo de desborde" />
      <span className="muted">
        0 → 100 % · anillo rojo = riesgo de desborde · borde oscuro = zona restringida
      </span>
    </section>
  );
}
