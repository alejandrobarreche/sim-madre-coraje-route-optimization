import { useState } from "react";
import type { DailyPlan, Network, ScenarioResult, Waste } from "../../contracts/types";
import {
  fmtClock,
  fmtDay,
  fmtDec2,
  fmtEuro,
  fmtEuro2,
  fmtInt,
  fmtKm,
  fmtNumber,
  fmtPct,
} from "../../lib/format";
import { type DayCost, type Economics, fixedDayCost, type LandingMetrics, planDayCost } from "../data";
import { JerezMap, MapCard, project } from "../JerezMap";
import { useSeen, WasteIcon } from "../ui";

type Column = {
  key: string;
  label: string;
  when: string;
  cost: DayCost | null;
  containers: string;
  km: string;
  overflows: string;
};

const fromPlan = (plan: DailyPlan | null) => ({
  containers: plan ? fmtInt(plan.kpis.n_containers) : "—",
  km: plan ? fmtKm(plan.kpis.km) : "—",
  overflows: plan ? fmtDec2(plan.kpis.expected_overflows) : "—",
});

/**
 * El mismo día con las tres políticas: el coste del día en barras con la misma escala (ruta frente a
 * desbordes), la tabla con el detalle al lado y tres cifras debajo.
 */
export function Compare(props: {
  metrics: LandingMetrics | null;
  s1: Record<Waste, ScenarioResult | null>;
  s2: Record<Waste, ScenarioResult | null>;
  waste: Waste;
  network: Network;
}) {
  const { metrics, waste } = props;
  const year = metrics?.fixed_routes?.year ?? 2025;
  const plan1 = props.s1[waste]?.plan ?? null;
  const plan2 = props.s2[waste]?.plan ?? null;
  const fixed = fixedDayCost(metrics, waste);
  const s1 = planDayCost(metrics, plan1, waste);
  const s2 = planDayCost(metrics, plan2, waste);
  const diag = metrics?.diagnosis?.by_waste[waste];
  const routes = metrics?.fixed_routes?.[waste];
  const days = routes?.route_days;
  const date = fmtDay(plan1?.date ?? "2026-11-23");

  const [shown, setShown] = useState<string[]>(["fixed", "s2", "s1"]);
  const toggle = (key: string) =>
    setShown((cur) =>
      cur.includes(key) ? (cur.length > 2 ? cur.filter((k) => k !== key) : cur) : [...cur, key],
    );

  const all: Column[] = [
    {
      key: "fixed",
      label: "Rutas fijas",
      when: `día medio de ${year}`,
      cost: fixed,
      containers: diag && days ? fmtNumber(diag.visits / days) : "—",
      km: routes ? fmtKm(routes.km_per_day) : "—",
      overflows: diag && days ? fmtDec2(diag.overflow_visits / days) : "—",
    },
    { key: "s2", label: "Sin sensores", when: date, cost: s2, ...fromPlan(plan2) },
    { key: "s1", label: "Con sensores", when: date, cost: s1, ...fromPlan(plan1) },
  ];
  const columns = all.filter((c) => shown.includes(c.key));
  const max = Math.max(...columns.map((c) => c.cost?.total ?? 0), 1);
  const word = waste === "TEX" ? "ropa" : "aceite";
  const [barsRef, barsSeen] = useSeen<HTMLDivElement>();

  const figs = [
    {
      label: "Desbordes esperados",
      value: plan1 ? fmtDec2(plan1.kpis.expected_overflows) : "—",
      sub: diag && days ? `con sensores, frente a ${fmtDec2(diag.overflow_visits / days)} al día` : "",
      win: true,
    },
    {
      label: "Contenedores visitados",
      value: plan1 ? fmtInt(plan1.kpis.n_containers) : "—",
      sub: diag && days ? `con sensores, frente a ${fmtNumber(diag.visits / days)} de media` : "",
    },
    {
      label: "Recorrido",
      value: plan1 ? `${fmtKm(plan1.kpis.km)} km` : "—",
      sub: routes ? `con sensores, frente a ${fmtKm(routes.km_per_day)} de media` : "",
    },
  ];

  const rows: { label: string; get: (c: Column) => string; strong?: boolean }[] = [
    { label: "Contenedores visitados", get: (c) => c.containers },
    { label: "Recorrido (km)", get: (c) => c.km },
    { label: "Coste de ruta", get: (c) => (c.cost ? fmtEuro2(c.cost.route) : "—") },
    { label: "Desbordes", get: (c) => c.overflows },
    { label: "Coste de los desbordes", get: (c) => (c.cost ? fmtEuro2(c.cost.overflow) : "—") },
    { label: "Coste del día", get: (c) => (c.cost ? fmtEuro2(c.cost.total) : "—"), strong: true },
  ];

  return (
    <section className="compare" id="comparar" aria-labelledby="compare-title">
      <header className="intro-head">
        <h2 id="compare-title" className="heading">
          {s1 && fixed
            ? `Con sensores, el día de ${word} cuesta ${fmtEuro2(s1.total)}; con las rutas fijas, ${fmtEuro2(fixed.total)}`
            : "¿Compensa sensorizar?"}
        </h2>
        <div className="intro-side">
          <p className="lead">
            {plan1 && routes
              ? `El mismo lunes 23 con las tres formas de recoger. Con sensores se hacen ${fmtKm(plan1.kpis.km)} km frente a ${fmtKm(routes.km_per_day)} de un día medio de rutas fijas${plan1.kpis.km > routes.km_per_day ? ", más ruta," : ","} pero casi no se desborda nada, y los desbordes son lo que más cuesta.`
              : "El mismo día con sensores, sin sensores y con las rutas fijas que se quieren sustituir."}
            {s2 && s1
              ? ` Sin sensores el día sale ${fmtEuro2(s2.total - s1.total)} más caro que con ellos: es lo que cuesta no saber cómo está cada contenedor.`
              : ""}
          </p>
        </div>
      </header>

      <div className="panel" data-reveal-group>
        <figure className="panel-g" data-reveal>
          <p className="lab">
            <WasteIcon waste={waste} />
            Coste de un día de recogida de {word}; elige qué comparar
          </p>
          <fieldset className="toggle compare-pick">
            <legend className="visually-hidden">Políticas que se comparan (al menos dos)</legend>
            {all.map((c) => {
              const on = shown.includes(c.key);
              return (
                <label key={c.key} className={on ? "is-on" : undefined}>
                  <input type="checkbox" checked={on} onChange={() => toggle(c.key)} />
                  {c.label}
                </label>
              );
            })}
          </fieldset>
          <div className={`cost-rows${barsSeen ? " is-seen" : ""}`} ref={barsRef}>
            {columns.map((c) => (
              <div key={c.key} className={c.key === "s1" ? "cost-row is-ours" : "cost-row"}>
                <p className="cost-label">
                  {c.label}
                  <span>{c.when}</span>
                </p>
                <div className="cost-track">
                  {c.cost ? (
                    <>
                      <span
                        className="cost-route"
                        style={{ width: `${(c.cost.route / max) * 100}%` }}
                        title={`Ruta: ${fmtEuro2(c.cost.route)}`}
                      />
                      <span
                        className="cost-over"
                        style={{ width: `${(c.cost.overflow / max) * 100}%` }}
                        title={`Desbordes: ${fmtEuro2(c.cost.overflow)}`}
                      />
                    </>
                  ) : null}
                </div>
                <p className="cost-total">{c.cost ? fmtEuro2(c.cost.total) : "En curso"}</p>
              </div>
            ))}
          </div>
          <ul className="cost-legend">
            <li>
              <span className="cost-dot cost-route" /> Ruta: km y conductor
            </li>
            <li>
              <span className="cost-dot cost-over" /> Desbordes
            </li>
          </ul>
        </figure>
        <div className="panel-c" data-reveal>
          <p className="lab">El detalle del día</p>
          <table className="cost-table">
            <thead>
              <tr>
                <th scope="col">
                  <span className="visually-hidden">Indicador</span>
                </th>
                {columns.map((c) => (
                  <th key={c.key} scope="col" className={c.key === "s1" ? "num is-ours" : "num"}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className={r.strong ? "is-strong" : undefined}>
                  <th scope="row">{r.label}</th>
                  {columns.map((c) => (
                    <td key={c.key} className={c.key === "s1" ? "num is-ours" : "num"}>
                      {r.get(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <dl className="figs compare-figs" data-reveal-group>
        {figs.map((f) => (
          <div key={f.label} className={f.win ? "is-win" : undefined} data-reveal>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
            <span>{f.sub}</span>
          </div>
        ))}
      </dl>

      {metrics?.economics && (
        <Decision
          metrics={metrics}
          economics={metrics.economics}
          network={props.network}
          plan={props.s2.TEX?.plan ?? null}
        />
      )}
    </section>
  );
}

const WASTES = ["TEX", "ACE"] as const;
const minus = (text: string) => text.replace("-", "−");

/**
 * La conclusión: qué proponemos, con el coste de un año de las tres políticas (los sensores aparte), el
 * ahorro, los desbordes y el retorno de los sensores. Los titulares dependen de los datos (S-23 a S-27).
 */
function Decision(props: {
  metrics: LandingMetrics;
  economics: Economics;
  network: Network;
  plan: DailyPlan | null;
}) {
  const { metrics, economics } = props;
  const year = economics.annual;
  const policy = (key: "fixed" | "S1" | "S2") => {
    const p = year.by_policy[key];
    return {
      route: WASTES.reduce((a, w) => a + p[w].operating_cost_eur, 0),
      overflow: WASTES.reduce((a, w) => a + p[w].overflow_cost_eur, 0),
      overflows: WASTES.reduce((a, w) => a + p[w].overflows, 0),
      kg: WASTES.reduce((a, w) => a + p[w].kg, 0),
    };
  };
  const fixed = policy("fixed");
  const s1 = policy("S1");
  const s2 = policy("S2");
  const sensors = year.sensor_annual_cost_eur;
  const payOff = year.sensors_pay_off;
  const pick = payOff ? s1 : s2;
  const pickCost = payOff ? s1.route + s1.overflow + sensors : s2.route + s2.overflow;
  const fixedCost = fixed.route + fixed.overflow;
  const saving = fixedCost - pickCost;
  const roi = (year.sensor_saving_eur - sensors) / sensors;
  const sens = metrics.sensitivity;
  const range = sens ? fmtPct(sens.relative_range) : null;

  const rows = [
    { key: "fixed", label: "Rutas fijas", when: "lo que se hace hoy", ...fixed, sensors: 0 },
    { key: "S1", label: "Con sensores", when: "en los 90", ...s1, sensors },
    { key: "S2", label: "Sin sensores", when: "con el histórico", ...s2, sensors: 0 },
  ];
  const ours = payOff ? "S1" : "S2";
  const max = Math.max(...rows.map((r) => r.route + r.overflow + r.sensors), 1);
  const [barsRef, barsSeen] = useSeen<HTMLDivElement>();

  const figs = [
    {
      label: "Ahorro al año",
      value: fmtEuro(saving),
      sub: `${fmtPct(saving / fixedCost)} menos que las rutas fijas`,
      win: true,
    },
    {
      label: "Desbordes al año",
      value: minus(fmtPct(pick.overflows / fixed.overflows - 1)),
      sub: `${fmtInt(pick.overflows)} frente a ${fmtInt(fixed.overflows)} con las rutas fijas`,
    },
    {
      label: "Retorno de sensorizar los 90",
      value: minus(fmtPct(roi)),
      sub: `ahorran ${fmtEuro(year.sensor_saving_eur)} al año y cuestan ${fmtEuro(sensors)}`,
    },
  ];

  return (
    <div className="decision" data-reveal-group>
      <header className="intro-head">
        <h3 className="heading" data-reveal>
          {payOff
            ? "Nuestra propuesta: planificar cada día con sensores"
            : "Nuestra propuesta: planificar cada día, sin sensores"}
        </h3>
        <div className="intro-side" data-reveal>
          <p className="lead">
            Planificar cada mañana qué contenedores vaciar ahorra {fmtEuro(saving)} al año frente a las rutas
            fijas, deja los desbordes en {fmtInt(pick.overflows)} al año y recoge {fmtInt(pick.kg - fixed.kg)}{" "}
            kg más de ropa y aceite, los que hoy se pierden al desbordarse.
            {payOff
              ? ` Con sensores la ruta ahorra ${fmtEuro(year.sensor_saving_eur)} más al año y los 90 sensores cuestan ${fmtEuro(sensors)}: compensan.`
              : ` Los sensores harían la ruta algo más barata, ${fmtEuro(year.sensor_saving_eur)} al año, pero los 90 cuestan ${fmtEuro(sensors)} al año: por cada euro en sensores se recuperan ${fmtDec2(year.sensor_saving_eur / sensors)} €.`}
          </p>
        </div>
      </header>

      <div className="panel">
        <figure className="panel-g" data-reveal>
          <p className="lab">
            Coste de un año de recogida de ropa y aceite, simulado del {fmtDay(economics.backtest_from)} al{" "}
            {fmtDay(economics.backtest_to)} y llevado a un año
          </p>
          <div className={`cost-rows${barsSeen ? " is-seen" : ""}`} ref={barsRef}>
            {rows.map((r) => (
              <div key={r.key} className={r.key === ours ? "cost-row is-ours" : "cost-row"}>
                <p className="cost-label">
                  {r.label}
                  <span>{r.when}</span>
                </p>
                <div className="cost-track">
                  <span
                    className="cost-route"
                    style={{ width: `${(r.route / max) * 100}%` }}
                    title={`Ruta: ${fmtEuro(r.route)}`}
                  />
                  <span
                    className="cost-over"
                    style={{ width: `${(r.overflow / max) * 100}%` }}
                    title={`Desbordes: ${fmtEuro(r.overflow)}`}
                  />
                  {r.sensors > 0 && (
                    <span
                      className="cost-sensor"
                      style={{ width: `${(r.sensors / max) * 100}%` }}
                      title={`Sensores: ${fmtEuro(r.sensors)}`}
                    />
                  )}
                </div>
                <p className="cost-total">{fmtEuro(r.route + r.overflow + r.sensors)}</p>
              </div>
            ))}
          </div>
          <ul className="cost-legend">
            <li>
              <span className="cost-dot cost-route" /> Ruta: km y conductor
            </li>
            <li>
              <span className="cost-dot cost-over" /> Desbordes
            </li>
            <li>
              <span className="cost-dot cost-sensor" /> Sensores: instalación y cuota
            </li>
          </ul>
        </figure>
        <div className="panel-c" data-reveal>
          <p className="claim">
            {year.break_even_install_cost_eur < 0
              ? "Ni con la instalación gratis compensan los sensores"
              : `Los sensores compensan si instalarlos cuesta menos de ${fmtEuro(year.break_even_install_cost_eur)}`}
          </p>
          {year.break_even_install_cost_eur < 0 && (
            <p>
              Cada sensor cuesta {fmtEuro2(year.sensor_fee_per_sensor_eur)} al año solo de cuota y ahorra{" "}
              {fmtEuro2(year.sensor_saving_per_sensor_eur)} en ruta: la diferencia no la cubre ningún precio
              de instalación.
            </p>
          )}
          {sens && !sens.first_change.all_sensors && (
            <p>
              Ningún parámetro del caso movido un {range} arriba o abajo hace que compense sensorizar los 90:
              la decisión aguanta.
            </p>
          )}
        </div>
      </div>

      {!payOff && <ProposalMap network={props.network} plan={props.plan} metrics={metrics} />}

      <dl className="figs compare-figs" data-reveal-group>
        {figs.map((f) => (
          <div key={f.label} className={f.win ? "is-win" : undefined} data-reveal>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
            <span>{f.sub}</span>
          </div>
        ))}
      </dl>
    </div>
  );
}

const nobreak = (id: string) => id.replace("-", "\u2011");
const PLACE: Record<string, string> = {
  calle: "en la calle",
  supermercado: "en un supermercado",
  colegio: "junto a un colegio",
  parroquia: "en una parroquia",
  "punto limpio": "en un punto limpio",
  "zona de bares": "en una zona de bares",
  mercado: "en un mercado",
};

/**
 * La propuesta dibujada para la ropa: la ruta del lunes 23 sin sensores (cada viaje con su color) sobre
 * los 60 contenedores, y los únicos que se pagan su sensor marcados con un pulso. Al lado, por qué esos
 * sí y el siguiente ya no (S-26). El detalle de cada contenedor sale al pasar el ratón.
 */
function ProposalMap(props: { network: Network; plan: DailyPlan | null; metrics: LandingMetrics }) {
  const { network, plan, metrics } = props;
  const [hover, setHover] = useState<string | null>(null);
  const partial = metrics.partial_sensors;
  const own = network.containers.filter((c) => c.waste === "TEX");
  const sensorIds = new Set(partial?.optimal.ids ?? []);
  const ranked = new Map((partial?.top ?? []).map((r) => [r.id, r]));
  const chosen = (partial?.top ?? []).filter((r) => sensorIds.has(r.id) && r.tipo === "TEX");
  const next = (partial?.top ?? []).find((r) => !sensorIds.has(r.id) && r.tipo === "TEX");
  const sensorCost = partial?.sensor_annual_cost_eur ?? 0;
  const at = new Map(own.map((c) => [c.id, project(c.lat, c.lon)]));
  const depot = project(network.depot.lat, network.depot.lon);
  const stops = new Map(
    (plan?.trips ?? []).flatMap((t) =>
      t.stops.map((s) => [s.container_id, { trip: t.index, stop: s }] as const),
    ),
  );
  const paths = (plan?.trips ?? []).map((t) => {
    const pts = [depot, ...t.stops.map((s) => at.get(s.container_id) ?? depot), depot];
    return { index: t.index, d: pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ") };
  });
  const active = hover ? own.find((c) => c.id === hover) : undefined;
  const activeStop = hover ? stops.get(hover) : undefined;
  const activeRank = hover ? ranked.get(hover) : undefined;

  return (
    <div className="panel proposal" data-reveal-group>
      <figure className="panel-g" data-reveal>
        <p className="lab">
          La propuesta para la ropa: la ruta del lunes 23 sin sensores y dónde sí poner uno
        </p>
        <div className="intro-map proposal-map tone-night">
          <JerezMap
            network={network}
            label="Contenedores de ropa de Jerez, la ruta del lunes 23 sin sensores y los contenedores con sensor que proponemos"
          >
            {paths.map((p) => (
              <path key={p.index} className={`proposal-trip is-trip-${p.index}`} d={p.d} />
            ))}
            {own.map((c) => {
              const [x, y] = at.get(c.id) ?? [0, 0];
              const sensor = sensorIds.has(c.id);
              const inRoute = stops.has(c.id);
              return (
                // biome-ignore lint/a11y/useSemanticElements: dentro de un SVG no cabe un <button>
                <g
                  key={c.id}
                  className={`proposal-pt${sensor ? " is-sensor" : inRoute ? " is-route" : ""}${hover === c.id ? " is-on" : ""}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${c.id} · ${c.barrio}${sensor ? " · con sensor" : inRoute ? " · en la ruta del lunes 23" : ""}`}
                  onMouseEnter={() => setHover(c.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(c.id)}
                  onBlur={() => setHover(null)}
                >
                  {sensor && <circle className="proposal-ping" cx={x} cy={y} r="14" />}
                  <circle className="proposal-dot" cx={x} cy={y} r={sensor ? 13 : inRoute ? 9 : 6} />
                  {sensor && (
                    <text className="proposal-label" x={x + 22} y={y + 10}>
                      {c.id}
                    </text>
                  )}
                </g>
              );
            })}
          </JerezMap>
          {active && (
            <MapCard at={at.get(active.id) ?? depot}>
              <p className="intro-card-title">{active.id}</p>
              <p className="intro-card-sub">{active.barrio}</p>
              {activeStop && (
                <p className="intro-card-sub">
                  Viaje {activeStop.trip}, llega a las {fmtClock(activeStop.stop.arrival_min)}
                </p>
              )}
              {activeRank && (
                <p className="intro-card-sub">
                  Un sensor le ahorraría {fmtEuro2(activeRank.value_eur)} al año y cuesta{" "}
                  {fmtEuro2(sensorCost)}
                </p>
              )}
              <p className="intro-card-when">
                {sensorIds.has(active.id)
                  ? "Con sensor"
                  : activeStop
                    ? "Se vacía el lunes 23"
                    : "Puede esperar a la siguiente ruta"}
              </p>
            </MapCard>
          )}
          <ul className="cost-legend proposal-legend">
            {paths.map((p) => (
              <li key={p.index}>
                <span className={`cost-dot is-trip-${p.index}`} /> Viaje {p.index}
              </li>
            ))}
            <li>
              <span className="cost-dot proposal-key-route" /> Se vacía el lunes 23
            </li>
            <li>
              <span className="cost-dot proposal-key-wait" /> Puede esperar
            </li>
            <li>
              <span className="cost-dot cost-over" /> Con sensor
            </li>
          </ul>
        </div>
      </figure>
      <div className="panel-c" data-reveal>
        <p className="claim">
          Planificar cada día los {fmtInt(own.length)} contenedores de ropa y poner sensor solo en{" "}
          {chosen.length ? chosen.map((r) => nobreak(r.id)).join(" y ") : "ninguno"}
        </p>
        {plan && (
          <p>
            El lunes 23, sin sensores, se vacían {fmtInt(plan.kpis.n_containers)} contenedores en{" "}
            {plan.trips.length} {plan.trips.length === 1 ? "viaje" : "viajes"} y {fmtKm(plan.kpis.km)} km, de
            vuelta en la base a las {fmtClock(plan.kpis.end_min ?? 0)}.
          </p>
        )}
        <ul className="proposal-list">
          {chosen.map((r) => (
            <li key={r.id}>
              <strong>{nobreak(r.id)}</strong> · {r.barrio}, {PLACE[r.ubicacion] ?? r.ubicacion}. Con sensor
              se vacía {fmtInt(r.visits_with)} veces al año en vez de {fmtInt(r.visits_without)}: ahorra{" "}
              {fmtEuro2(r.value_eur)} y el sensor cuesta {fmtEuro2(sensorCost)}.
            </li>
          ))}
        </ul>
        {next && (
          <p>
            El siguiente, {nobreak(next.id)} en {next.barrio}, ya no se paga: ahorraría{" "}
            {fmtEuro2(next.value_eur)} al año y su sensor cuesta {fmtEuro2(sensorCost)}.
          </p>
        )}
      </div>
    </div>
  );
}
