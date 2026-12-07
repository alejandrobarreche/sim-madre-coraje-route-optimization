import { Segmented } from "../components/Segmented";
import type { ScenarioResult, Waste } from "../contracts/types";
import type { Metrics } from "../lib/data";
import {
  fmtDay,
  fmtDec2,
  fmtEuro2,
  fmtEuroPerKg,
  fmtInt,
  fmtKm,
  fmtNumber,
  fmtPct,
  WASTE_LABEL,
} from "../lib/format";
import type { Route } from "../lib/route";

type Column = {
  title: string;
  note: string;
  containers?: number;
  km?: number;
  routeCost?: number;
  overflows?: number;
  overflowCost?: number;
};

const value = (v: number | undefined, f: (n: number) => string) => (v === undefined ? "—" : f(v));

/** El mismo día con sensores y sin ellos, frente al día medio de las rutas fijas que se quieren sustituir. */
export function CompareView(props: {
  route: Route;
  navigate: (r: Partial<Route>) => void;
  metrics: Metrics | null;
  s1: ScenarioResult | null;
  s2: ScenarioResult | null;
  date: string;
}) {
  const { route, navigate, metrics } = props;
  const waste: Waste = route.waste;
  const diag = metrics?.diagnosis?.by_waste[waste];
  const fixed = metrics?.fixed_routes?.[waste];
  // coste de un desborde: el que usa el diagnóstico (30 € textil, 20 € aceite)
  const unitOverflow =
    diag && fixed && diag.overflow_visits ? fixed.overflow_cost_eur / diag.overflow_visits : undefined;

  const fromPlan = (r: ScenarioResult | null, title: string, note: string): Column => {
    const k = r?.plan?.kpis;
    return {
      title,
      note,
      containers: k?.n_containers,
      km: k?.km,
      routeCost: k ? Math.round((k.route_cost_eur + k.driver_cost_eur) * 100) / 100 : undefined,
      overflows: k?.expected_overflows,
      overflowCost: k && unitOverflow !== undefined ? k.expected_overflows * unitOverflow : undefined,
    };
  };
  const days = fixed?.route_days;
  const columns: Column[] = [
    {
      title: `Rutas fijas · día medio de ${metrics?.fixed_routes?.year ?? "2025"}`,
      note: "Desbordes observados al llegar",
      containers: diag && days ? diag.visits / days : undefined,
      km: fixed?.km_per_day,
      routeCost: fixed && days ? fixed.cost_eur / days : undefined,
      overflows: diag && days ? diag.overflow_visits / days : undefined,
      overflowCost: fixed && days ? fixed.overflow_cost_eur / days : undefined,
    },
    fromPlan(
      props.s1,
      `Con sensores · ${fmtDay(props.date)}`,
      "Desbordes esperados antes de la siguiente ruta",
    ),
    fromPlan(
      props.s2,
      `Sin sensores · ${fmtDay(props.date)}`,
      "Pendiente del modelo de estimación (#14–#17)",
    ),
  ];
  const cents = (v: number) => Math.round(v * 100) / 100;
  // el total suma las dos cifras tal como se muestran, al céntimo
  const total = (c: Column) =>
    c.routeCost !== undefined && c.overflowCost !== undefined
      ? cents(c.routeCost) + cents(c.overflowCost)
      : undefined;

  const rows: { label: string; get: (c: Column) => string }[] = [
    { label: "Contenedores visitados", get: (c) => value(c.containers, fmtNumber) },
    { label: "Recorrido (km)", get: (c) => value(c.km, fmtKm) },
    { label: "Coste de rutas (km + conductor)", get: (c) => value(c.routeCost, fmtEuro2) },
    { label: "Desbordes", get: (c) => value(c.overflows, fmtDec2) },
    { label: "Coste de los desbordes", get: (c) => value(c.overflowCost, fmtEuro2) },
    { label: "Coste total del día", get: (c) => value(total(c), fmtEuro2) },
  ];

  return (
    <>
      <section className="title-row">
        <div className="title-text">
          <h1>Comparar escenarios · {WASTE_LABEL[waste]}</h1>
          <p className="finding">
            {diag && fixed
              ? `En ${metrics?.fixed_routes?.year} se desbordó el ${fmtPct(diag.overflow_rate, 1)} de las visitas: ${fmtEuro2(fixed.overflow_cost_eur)} en desbordes frente a ${fmtEuro2(fixed.cost_eur)} de rutas`
              : "Mismo día, mismo vehículo: con sensores, sin sensores y el sistema actual"}
          </p>
        </div>
        <div className="title-actions">
          <Segmented
            label="Residuo"
            value={waste}
            onChange={(w) => navigate({ waste: w })}
            options={[
              { value: "TEX", label: WASTE_LABEL.TEX },
              { value: "ACE", label: WASTE_LABEL.ACE },
            ]}
          />
        </div>
      </section>

      <section className="card" aria-labelledby="compare-title">
        <header className="card-head">
          <h2 id="compare-title">Un día de recogida</h2>
          <span className="faint">
            Un día concreto frente a la media de un año: la proyección anual llega con #18
          </span>
        </header>
        <table className="compare">
          <thead>
            <tr>
              <th scope="col">Indicador</th>
              {columns.map((c) => (
                <th key={c.title} scope="col" className="num">
                  {c.title}
                  <span className="sub">{c.note}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className={row.label.startsWith("Coste total") ? "total" : undefined}>
                <th scope="row">{row.label}</th>
                {columns.map((c) => (
                  <td key={c.title} className="num">
                    {row.get(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {diag && fixed && (
        <section className="card" aria-labelledby="why-title">
          <header className="card-head">
            <h2 id="why-title">Por qué cambiar las rutas fijas</h2>
            <span className="faint">Histórico de {metrics?.diagnosis?.year}</span>
          </header>
          <dl className="facts">
            <div>
              <dt>Visitas con el contenedor desbordado</dt>
              <dd className="num">{fmtPct(diag.overflow_rate, 1)}</dd>
              <dd className="kpi-sub">
                {fmtInt(diag.overflow_visits)} de {fmtInt(diag.visits)} visitas
              </dd>
            </div>
            <div>
              <dt>Visitas a contenedores casi vacíos</dt>
              <dd className="num">{fmtPct(diag.near_empty_rate, 1)}</dd>
              <dd className="kpi-sub">{fmtInt(diag.near_empty_visits)} visitas que no hacían falta</dd>
            </div>
            <div>
              <dt>Coste por kg recogido</dt>
              <dd className="num">{fmtEuroPerKg(fixed.cost_per_kg_eur)}</dd>
              <dd className="kpi-sub">
                {fmtEuroPerKg(fixed.cost_per_kg_with_overflows_eur)} contando los desbordes
              </dd>
            </div>
          </dl>
        </section>
      )}
    </>
  );
}
