import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import type { Waste } from "../contracts/types";

/** El anillo abierto de Vuelta alrededor de la base: el motivo de toda la página. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <circle
        cx="32"
        cy="32"
        r="27"
        fill="none"
        stroke="currentColor"
        strokeWidth="8"
        strokeDasharray="132 38"
        strokeLinecap="round"
        transform="rotate(-60 32 32)"
      />
      <circle cx="32" cy="32" r="9" fill="var(--accent)" />
    </svg>
  );
}

/** Cita a un supuesto del registro: un enlace a su tabla en el informe, no un código suelto. */
export function Assumption({ id }: { id: string }) {
  return (
    <a className="assumption" href="./docs/report/#supuestos" title="Ver el supuesto en el informe">
      supuesto {id}
    </a>
  );
}

/** Camiseta: la ropa en toda la página. */
export function ShirtIcon({ className }: { className?: string }) {
  return (
    <svg className={className ?? "waste-icon"} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8.5 3 3.5 5.8 2 10.6l3.2 1.4V21h13.6v-9l3.2-1.4-1.5-4.8L15.5 3c-.6 1.6-1.9 2.6-3.5 2.6S9.1 4.6 8.5 3z" />
    </svg>
  );
}

/** Botella con una gota: el aceite en toda la página. */
export function BottleIcon({ className }: { className?: string }) {
  return (
    <svg className={className ?? "waste-icon"} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10 2h4v3.2l2.4 2.6V20a2 2 0 0 1-2 2H9.6a2 2 0 0 1-2-2V7.8L10 5.2z" />
      <path className="waste-icon-drop" d="M12 10.5c1.3 1.7 2 2.8 2 3.7a2 2 0 0 1-4 0c0-.9.7-2 2-3.7z" />
    </svg>
  );
}

export const WasteIcon = ({ waste, className }: { waste: Waste; className?: string }) =>
  waste === "TEX" ? <ShirtIcon className={className} /> : <BottleIcon className={className} />;

export function WasteToggle(props: { value: Waste; onChange: (w: Waste) => void; label: string }) {
  const id = useId();
  return (
    <fieldset className="toggle" aria-labelledby={id}>
      <legend id={id} className="visually-hidden">
        {props.label}
      </legend>
      {(["TEX", "ACE"] as const).map((w) => (
        <label key={w} className={props.value === w ? "is-on" : undefined}>
          <input
            type="radio"
            name={id}
            value={w}
            checked={props.value === w}
            onChange={() => props.onChange(w)}
          />
          <WasteIcon waste={w} />
          <span className="toggle-text">{w === "TEX" ? "Ropa" : "Aceite"}</span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * Cabecera de las secciones principales, siempre con la misma lógica: antetítulo «parte · tema», título y
 * entradilla. `split` (la de casi todas) pone la entradilla en la columna derecha, alineada por la base con
 * la primera línea del título; `stat` (solo la primera sección) apila el bloque y abre con la cifra grande.
 */
export function SectionHead(props: {
  id: string;
  eyebrow: string;
  title: ReactNode;
  lead: ReactNode;
  stat?: string;
  variant?: "split" | "stat";
  children?: ReactNode;
}) {
  const variant = props.variant ?? "split";
  return (
    <header className={`section-head section-head-${variant}`} data-reveal-group>
      <p className="eyebrow" data-reveal>
        {props.eyebrow}
      </p>
      <h2 id={props.id} className="heading" data-reveal>
        {props.stat && <span className="head-stat">{props.stat}</span>}
        {props.stat && " "}
        {props.title}
      </h2>
      <div className="section-head-side" data-reveal>
        <p className="lead">{props.lead}</p>
        {props.children}
      </div>
    </header>
  );
}

/** `true` desde que el elemento entra en pantalla: dispara una animación una sola vez. */
export function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setSeen(true), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}
