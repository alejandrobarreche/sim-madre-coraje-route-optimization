import type { CSSProperties } from "react";
import type { Network, ScenarioResult, Waste } from "../../contracts/types";
import { fmtInt, fmtNumber, fmtPct } from "../../lib/format";
import type { FillModel, LandingMetrics } from "../data";
import { useSeen, WasteIcon } from "../ui";
import { EstimateIntro } from "./Model";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MONTH_NAMES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
const WORD: Record<Waste, string> = { TEX: "ropa", ACE: "aceite" };
const fmtFactor = (f: number) => `×${f.toLocaleString("es-ES", { maximumFractionDigits: 2 })}`;

/** Cuatro pictogramas de 48 × 48 para las trampas del histórico, con el trazo de la página. */
const TRAP_ART = {
  censored: (
    <>
      <path className="pict-line" d="M12 16h24l-2 26H14z" />
      <path className="pict-accent" d="M10 16c2-6 8-8 14-6 5-4 12-2 14 4 2 1 2 2 0 2z" />
      <path className="pict-dash" d="M6 16h36" />
    </>
  ),
  missing: (
    <>
      <path className="pict-line" d="M24 4v8M12 16h24M14 16l-6 14h12zM34 16l-6 14h12z" />
      <text className="pict-text" x="24" y="44" textAnchor="middle">
        ?
      </text>
    </>
  ),
  irregular: (
    <>
      <path className="pict-line" d="M4 30h40" />
      <path className="pict-line" d="M6 24v12M16 24v12M24 24v12M40 24v12" />
      <path className="pict-accent-line" d="M24 16h16" />
    </>
  ),
  fresh: (
    <>
      <circle className="pict-fill" cx="8" cy="24" r="4" />
      <circle className="pict-fill" cx="20" cy="24" r="4" />
      <circle className="pict-ring" cx="32" cy="24" r="4" />
      <circle className="pict-ring" cx="44" cy="24" r="3" />
    </>
  ),
} as const;

/** Doce columnas que salen de la línea del mes normal (×1): hacia arriba se llena más, hacia abajo menos. */
function MonthChart({ factors }: { factors: Record<string, number> }) {
  const values = MONTHS.map((_, i) => factors[String(i + 1)] ?? 1);
  const span = Math.max(0.45, ...values.map((v) => Math.abs(v - 1)));
  const h = 220;
  const mid = h / 2;
  const scale = (mid - 18) / span;
  const w = 600;
  const col = w / 12;
  return (
    <svg className="month-chart" viewBox={`0 0 ${w} ${h + 26}`} role="img" aria-label="Factor de cada mes">
      {values.map((v, i) => {
        const top = v >= 1 ? mid - (v - 1) * scale : mid;
        const height = Math.max(Math.abs(v - 1) * scale, 1.5);
        const tone = v >= 1.1 ? "is-high" : v <= 0.9 ? "is-low" : "";
        return (
          <g
            key={MONTHS[i]}
            className={`month ${tone} ${v >= 1 ? "is-up" : "is-down"}`}
            style={{ "--i": i } as CSSProperties}
          >
            <title>{`${MONTH_NAMES[i]}: ${fmtFactor(v)}`}</title>
            <rect x={i * col + col * 0.18} y={top} width={col * 0.64} height={height} rx="3" />
            <text className="month-value" x={i * col + col / 2} y={v >= 1 ? top - 6 : top + height + 14}>
              {tone ? fmtFactor(v) : ""}
            </text>
            <text className="month-label" x={i * col + col / 2} y={h + 20}>
              {MONTHS[i]}
            </text>
          </g>
        );
      })}
      <line className="month-base" x1="0" x2={w} y1={mid} y2={mid} />
    </svg>
  );
}

/** Factor de cada tipo de ubicación frente a la media del residuo, de mayor a menor. */
function PlaceBars({ factors }: { factors: Record<string, number> }) {
  const rows = Object.entries(factors).sort((a, b) => b[1] - a[1]);
  const max = Math.max(...rows.map((r) => r[1]), 1);
  return (
    <ul className="place-bars">
      {rows.map(([place, f]) => (
        <li key={place}>
          <span className="place-name">{place}</span>
          <span className="place-track">
            <span className={f >= 1.2 ? "is-high" : undefined} style={{ width: `${(f / max) * 100}%` }} />
            <span className="place-one" style={{ left: `${(1 / max) * 100}%` }} />
          </span>
          <span className="place-value">{fmtFactor(f)}</span>
        </li>
      ))}
    </ul>
  );
}

export function Estimation(props: {
  metrics: LandingMetrics | null;
  waste: Waste;
  network: Network;
  s2: Record<Waste, ScenarioResult | null>;
}) {
  const { metrics, waste } = props;
  const history = metrics?.data?.history;
  const model: FillModel | undefined = metrics?.estimation_s2?.by_waste[waste];
  const validation = metrics?.validation_s2?.by_waste[waste];
  const word = WORD[waste];
  const obs = model?.observations;
  const obsTotal = obs ? obs.exact + obs.censored + obs.interval : 0;
  const bounded = obs && obsTotal ? (obs.censored + obs.interval) / obsTotal : null;
  const months = model ? MONTHS.map((_, i) => model.monthly_factor[String(i + 1)] ?? 1) : [];
  const peak = months.length ? months.indexOf(Math.max(...months)) : -1;
  const low = months.length ? months.indexOf(Math.min(...months)) : -1;
  const places = model ? Object.entries(model.location_factor).sort((a, b) => b[1] - a[1]) : [];
  const top = places[0];
  const [chartsRef, chartsSeen] = useSeen<HTMLDivElement>();
  const [obsRef, obsSeen] = useSeen<HTMLDivElement>();

  const traps = [
    {
      art: TRAP_ART.censored,
      name: "Desbordados",
      note: history ? `${fmtPct(history.overflow_rate, 1)} de las visitas` : "censurados",
      text: "Los kg anotados son la capacidad, no lo depositado: dicen que había al menos eso.",
    },
    {
      art: TRAP_ART.missing,
      name: "Sin peso",
      note: history ? `${fmtPct(history.missing_weight_rate, 1)} de las visitas` : "sin báscula",
      text: "El estado anotado (casi vacío, medio, lleno) acota entre qué kg estaba.",
    },
    {
      art: TRAP_ART.irregular,
      name: "Intervalos irregulares",
      note: "festivos y cancelaciones",
      text: "El ritmo se mide por día transcurrido, no por visita.",
    },
    {
      art: TRAP_ART.fresh,
      name: "Contenedores nuevos",
      note: "3 de ropa en 2026",
      text: "Parten del ritmo de los de su tipo de ubicación hasta tener visitas propias.",
    },
  ];

  return (
    <>
      <EstimateIntro network={props.network} s2={props.s2} metrics={metrics} waste={waste} />

      <section className="estimation sheet sheet-over" aria-labelledby="traps-title">
        <header className="intro-head">
          <h2 id="traps-title" className="heading">
            {bounded !== null
              ? `${fmtPct(bounded)} de las visitas de ${word} no dicen cuánto había, solo una cota`
              : "Muchas visitas no dicen cuánto había, solo una cota"}
          </h2>
          <div className="intro-side">
            <p className="lead">
              Cuando el contenedor estaba desbordado, lo anotado es su capacidad: lo que cayó fuera no se
              pesó. Otras veces la báscula falló. Tirar esas visitas haría creer que los contenedores que más
              se llenan son más lentos de lo que son, así que el modelo las usa como lo que son: un mínimo o
              un rango.
            </p>
          </div>
        </header>

        <div className={`est-obs${obsSeen ? " is-seen" : ""}`} ref={obsRef} data-reveal-group>
          {obs && (
            <div className="obs-bar" data-reveal>
              {(
                [
                  ["exact", "Peso exacto", obs.exact],
                  ["censored", "Al menos la capacidad", obs.censored],
                  ["interval", "Entre dos cotas", obs.interval],
                ] as const
              ).map(([key, label, n]) => (
                <div key={key} className={`obs-seg obs-${key}`} style={{ flexGrow: n }}>
                  <span className="obs-fill" />
                  <strong>{fmtInt(n)}</strong>
                  <span>{label}</span>
                </div>
              ))}
            </div>
          )}
          <ul className="traps" data-reveal>
            {traps.map((t) => (
              <li key={t.name}>
                <svg className="pict" viewBox="0 0 48 48" aria-hidden="true">
                  {t.art}
                </svg>
                <div>
                  <p className="trap-name">
                    {t.name} <span>{t.note}</span>
                  </p>
                  <p className="trap-text">{t.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {model && (
        <section className="estimation estimation-drivers" aria-labelledby="drivers-title">
          <header className="intro-head">
            <h2 id="drivers-title" className="heading">
              En {MONTH_NAMES[peak]} entra un {fmtPct((months[peak] ?? 1) - 1)} más de {word} que en un mes
              normal; en {MONTH_NAMES[low]}, un {fmtPct(1 - (months[low] ?? 1))} menos
            </h2>
            <div className="intro-side">
              <p className="lead">
                {waste === "TEX"
                  ? `La ropa sube con los cambios de armario de primavera y otoño y cae en verano; junto a los colegios, en julio y agosto baja a un ${fmtPct(model.school_break_factor)} de su ritmo.`
                  : "El aceite sube después de Navidad, en Semana Santa y con la Feria del Caballo en mayo, sobre todo en las zonas de bares."}{" "}
                Cada año se deposita un {fmtPct(model.yearly_growth, 1)} más.
                {top
                  ? ` Y el sitio pesa: un contenedor en ${top[0].toLowerCase()} se llena a ${fmtFactor(top[1]).slice(1)} veces el ritmo medio.`
                  : ""}
              </p>
            </div>
          </header>
          <div
            className={`panel est-charts${chartsSeen ? " is-seen" : ""}`}
            ref={chartsRef}
            data-reveal-group
          >
            <figure className="panel-g" data-reveal>
              <p className="lab">
                <WasteIcon waste={waste} />
                Cuánto se llena cada mes frente a un mes normal
              </p>
              <MonthChart factors={model.monthly_factor} />
            </figure>
            <figure className="panel-c" data-reveal>
              <p className="lab">
                <WasteIcon waste={waste} />
                Ritmo de cada tipo de ubicación frente a la media
              </p>
              <PlaceBars factors={model.location_factor} />
            </figure>
          </div>
        </section>
      )}

      <section className="estimation estimation-validation" aria-labelledby="validation-title">
        <header className="intro-head">
          <h2 id="validation-title" className="heading">
            {validation
              ? `Probado a ciegas, anticipó ${validation.confusion.anticipated} de los ${validation.overflows} desbordes del otoño`
              : "Probado a ciegas con las recogidas del otoño"}
          </h2>
          <div className="intro-side">
            <p className="lead">
              Se entrenó solo con las recogidas hasta el 31 de agosto de 2026 y tuvo que predecir las de
              septiembre a noviembre sin saber lo que se encontró en ellas.
              {validation
                ? ` El precio de no dejar pasar desbordes son ${validation.confusion.false_alarms} falsas alarmas: visitas que mandó hacer y que no hacían falta.`
                : ""}
            </p>
          </div>
        </header>
        {validation ? (
          <dl className="figs" data-reveal-group>
            <div data-reveal>
              <dt>Error medio por visita</dt>
              <dd>{fmtNumber(validation.mae_kg)} kg</dd>
              <span>frente a {fmtNumber(validation.mae_naive_kg)} kg con el ritmo medio de cada uno</span>
            </div>
            <div className="is-win" data-reveal>
              <dt>Desbordes anticipados</dt>
              <dd>
                {validation.confusion.anticipated} de {validation.overflows}
              </dd>
              <span>
                {fmtPct(validation.confusion.anticipated / Math.max(validation.overflows, 1))} de los reales
              </span>
            </div>
            <div data-reveal>
              <dt>Falsas alarmas</dt>
              <dd>{validation.confusion.false_alarms}</dd>
              <span>visitas avisadas que no llegaron a desbordarse</span>
            </div>
          </dl>
        ) : (
          <p className="validation-pending">La validación aún no está calculada: ejecuta `make all`.</p>
        )}
      </section>
    </>
  );
}
