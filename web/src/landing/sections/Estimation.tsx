import type { Waste } from "../../contracts/types";
import { fmtInt, fmtNumber, fmtPct } from "../../lib/format";
import type { FillModel, LandingMetrics } from "../data";
import { Assumption, SectionHead, WasteIcon } from "../ui";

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
          <g key={MONTHS[i]} className={`month ${tone}`}>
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

export function Estimation({ metrics, waste }: { metrics: LandingMetrics | null; waste: Waste }) {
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
    <section className="estimation" id="sin-sensores" aria-labelledby="estimation-title">
      <SectionHead
        id="estimation-title"
        eyebrow="Escenario 2 · sin sensores"
        title="El llenado se estima con el histórico de recogidas"
        lead={`Sin lecturas, cuánto lleva cada contenedor se estima con las ${history ? fmtInt(history.visits) : "3.689"} visitas del histórico. El modelo tiene que leer bien unos datos con trampas y descubrir qué mueve el llenado.`}
      />

      <div className="panel" data-reveal-group>
        <figure className="panel-g" data-reveal>
          <p className="lab">
            <WasteIcon waste={waste} />
            Cómo entra cada visita de {word} en el modelo
          </p>
          {obs && (
            <div className="obs-bar">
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
          <ul className="traps">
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
        </figure>
        <div className="panel-c" data-reveal>
          <p className="lab">Trampas del histórico</p>
          <p className="claim">
            {bounded !== null
              ? `${fmtPct(bounded)} de las visitas de ${word} no dan el peso exacto, pero sí una cota.`
              : "Muchas visitas no dan el peso exacto, pero sí una cota."}
          </p>
          <p>
            Tirarlas sesgaría el ritmo hacia abajo justo en los contenedores que más se llenan. El modelo las
            usa como lo que son: una visita desbordada dice que se depositó al menos la capacidad (
            <Assumption id="S-16" />) y una sin peso, que estaba entre las fronteras de su estado (
            <Assumption id="S-17" />
            ).
          </p>
        </div>
      </div>

      {model && (
        <div className="panel" data-reveal-group>
          <figure className="panel-g" data-reveal>
            <p className="lab">
              <WasteIcon waste={waste} />
              Cuánto se llena cada mes; la línea es un mes normal (×1)
            </p>
            <MonthChart factors={model.monthly_factor} />
          </figure>
          <div className="panel-c" data-reveal>
            <p className="lab">Lo que mueve el llenado · el calendario</p>
            <p className="claim">
              En {MONTH_NAMES[peak]} se deposita un {fmtPct((months[peak] ?? 1) - 1)} más de {word} que en un
              mes normal; en {MONTH_NAMES[low]}, un {fmtPct(1 - (months[low] ?? 1))} menos.
            </p>
            <p>
              {waste === "TEX"
                ? `La ropa sube con los cambios de armario de primavera y otoño y cae en verano. Los contenedores junto a colegios bajan en julio y agosto a un ${fmtPct(model.school_break_factor)} de su ritmo.`
                : "El aceite sube después de Navidad, en Semana Santa y con la Feria del Caballo en mayo, sobre todo en las zonas de bares."}{" "}
              Además, el volumen crece un {fmtPct(model.yearly_growth, 1)} al año.
            </p>
          </div>
        </div>
      )}

      {model && top && (
        <div className="panel" data-reveal-group>
          <figure className="panel-g" data-reveal>
            <p className="lab">
              <WasteIcon waste={waste} />
              Ritmo de cada tipo de ubicación frente a la media
            </p>
            <PlaceBars factors={model.location_factor} />
          </figure>
          <div className="panel-c" data-reveal>
            <p className="lab">Lo que mueve el llenado · el sitio</p>
            <p className="claim">
              Un contenedor de {word} en {top[0]} se llena a {fmtFactor(top[1]).slice(1)} veces el ritmo
              medio.
            </p>
            <p>
              Cada contenedor tiene su propio ritmo, pero se apoya en el de su tipo de ubicación: así los que
              tienen poca historia no dependen de cuatro visitas (<Assumption id="S-18" />
              ).
            </p>
          </div>
        </div>
      )}

      <div className="validation" data-reveal-group>
        <p className="lab" data-reveal>
          Validación · entrenado hasta el 31 de agosto de 2026 y probado con las recogidas de septiembre a
          noviembre
        </p>
        {validation ? (
          <dl className="figs" data-reveal>
            <div>
              <dt>Error medio por visita</dt>
              <dd>{fmtNumber(validation.mae_kg)} kg</dd>
              <span>frente a {fmtNumber(validation.mae_naive_kg)} kg con el ritmo medio de cada uno</span>
            </div>
            <div className="is-win">
              <dt>Desbordes anticipados</dt>
              <dd>
                {validation.confusion.anticipated} de {validation.overflows}
              </dd>
              <span>
                {fmtPct(validation.confusion.anticipated / Math.max(validation.overflows, 1))} de los reales
              </span>
            </div>
            <div>
              <dt>Falsas alarmas</dt>
              <dd>{validation.confusion.false_alarms}</dd>
              <span>visitas avisadas que no llegaron a desbordarse</span>
            </div>
          </dl>
        ) : (
          <p className="validation-pending">La validación aún no está calculada: ejecuta `make all`.</p>
        )}
      </div>
    </section>
  );
}
