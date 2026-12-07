import katex from "katex";
import { useId } from "react";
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
          {w === "TEX" ? "Ropa" : "Aceite"}
        </label>
      ))}
    </fieldset>
  );
}

/** Fórmula con KaTeX, renderizada al montar; sin script queda el código TeX legible. */
export function Tex({ children, block = false }: { children: string; block?: boolean }) {
  const html = katex.renderToString(children, {
    displayMode: block,
    throwOnError: false,
    output: "htmlAndMathml",
  });
  // KaTeX genera el HTML a partir de nuestra propia cadena TeX, no de datos de usuario
  // biome-ignore lint/security/noDangerouslySetInnerHtml: salida de KaTeX sobre TeX fijo
  return <span className={block ? "tex tex-block" : "tex"} dangerouslySetInnerHTML={{ __html: html }} />;
}
