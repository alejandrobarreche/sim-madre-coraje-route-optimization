import { type CSSProperties, useEffect, useRef, useState } from "react";
import type { Network, Waste } from "../../contracts/types";
import { fmtEuro, fmtEuroPerKg, fmtInt, fmtKm, fmtNumber, fmtPct } from "../../lib/format";
import type { LandingMetrics } from "../data";
import { JerezMap, MapCard, project } from "../JerezMap";
import { reducedMotion } from "../motion";
import { WasteIcon } from "../ui";

const NAME: Record<Waste, string> = { TEX: "Ropa", ACE: "Aceite" };

const DAY: Record<string, string> = { L: "lunes", X: "miércoles", V: "viernes" };

/** Cuándo pasa hoy el vehículo por un sector de la ruta fija. */
function sectorSchedule(waste: Waste, sector: string) {
  if (waste === "ACE") return "Un miércoles de cada cuatro: cada 28 días";
  const week = sector.charAt(1) === "1" ? "impares" : "pares";
  return `Los ${DAY[sector.charAt(0)] ?? sector.charAt(0)} de las semanas ${week}: cada 14 días`;
}

/**
 * Apertura del problema: el mapa de Jerez con la base, los contenedores y las rutas fijas por sector.
 * Recorre los sectores solo; el detalle sale únicamente mientras se señala uno.
 */
export function NetworkIntro({ network, waste }: { network: Network; waste: Waste }) {
  const own = network.containers.filter((c) => c.waste === waste);
  const sectors = [...new Set(own.map((c) => c.current_sector))].sort();
  const [pick, setPick] = useState<{ waste: Waste; sector: string } | null>(null);
  const picked = pick?.waste === waste ? pick.sector : null;
  const setPicked = (sector: string) => setPick({ waste, sector });
  const [auto, setAuto] = useState(0);
  const active = picked ?? sectors[auto % sectors.length];

  useEffect(() => {
    if (picked || reducedMotion()) return;
    const t = window.setInterval(() => setAuto((a) => a + 1), 2800);
    return () => window.clearInterval(t);
  }, [picked]);

  const [bx, by] = project(network.depot.lat, network.depot.lon);
  const groups = sectors.map((sector) => {
    const pts = own.filter((c) => c.current_sector === sector);
    const xy = pts.map((c) => project(c.lat, c.lon));
    const cx = xy.reduce((a, p) => a + p[0], 0) / xy.length;
    const cy = xy.reduce((a, p) => a + p[1], 0) / xy.length;
    const barrios = [...new Set(pts.map((c) => c.barrio))];
    return { sector, pts, cx, cy, barrios };
  });
  const current = groups.find((g) => g.sector === active);
  const vehicle = waste === "TEX" ? "El camión" : "La furgoneta";

  return (
    <section className="intro tone-night" id="problema" aria-labelledby="intro-title">
      <div className="intro-stage">
        <figure className="intro-map">
          <JerezMap
            network={network}
            label={`Contenedores de ${NAME[waste].toLowerCase()} de Jerez por sector de ruta fija`}
          >
            {groups.map((g) => {
              const on = g.sector === active;
              const mx = (bx + g.cx) / 2;
              const my = Math.min(by, g.cy) - 70;
              return (
                // biome-ignore lint/a11y/useSemanticElements: dentro de un SVG no cabe un <button>
                <g
                  key={g.sector}
                  className={`intro-sector${on ? " is-on" : ""}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`Sector ${g.sector}`}
                  onMouseEnter={() => setPicked(g.sector)}
                  onMouseLeave={() => setPick(null)}
                  onFocus={() => setPicked(g.sector)}
                  onBlur={() => setPick(null)}
                  onClick={() => setPicked(g.sector)}
                  onKeyDown={(e) => e.key === "Enter" && setPicked(g.sector)}
                >
                  <path className="intro-arc" d={`M${bx} ${by} Q${mx} ${my} ${g.cx} ${g.cy}`} />
                  {g.pts.map((c) => {
                    const [x, y] = project(c.lat, c.lon);
                    return <circle key={c.id} className="intro-dot" cx={x} cy={y} r={on ? 12 : 8} />;
                  })}
                  <text className="intro-label" x={g.cx} y={g.cy - 18}>
                    {g.sector}
                  </text>
                </g>
              );
            })}
          </JerezMap>
          {current && picked && (
            <MapCard at={[current.cx, current.cy]} className="glass-dark">
              <p className="intro-card-title">
                <WasteIcon waste={waste} /> Sector {current.sector}
              </p>
              <p className="intro-card-sub">
                {current.pts.length} contenedores de {NAME[waste].toLowerCase()} en{" "}
                {current.barrios.slice(0, 3).join(", ")}
                {current.barrios.length > 3 ? " y más" : ""}
              </p>
              <p className="intro-card-when">{sectorSchedule(waste, current.sector)}</p>
            </MapCard>
          )}
        </figure>
        <p className="intro-hint">
          {own.length} contenedores de {NAME[waste].toLowerCase()} y sus sectores de ruta fija; pasa por un
          sector
        </p>
      </div>
      <header className="intro-text">
        <h2 id="intro-title" className="heading">
          Madre Coraje recoge la ropa y el aceite usados de 90 contenedores de Jerez con un camión y una
          furgoneta
        </h2>
        <div className="intro-side">
          <p className="lead">
            Los dos salen de la base de Guadalcacín y vuelven a ella a descargar: la ropa se clasifica allí y
            el aceite va a la fábrica de jabón.
          </p>
          <p className="lead">
            Hoy cada contenedor pertenece a un sector y se vacía el día que le toca, esté como esté: los seis
            sectores de ropa cada 14 días y los cuatro de aceite cada 28. {vehicle} no sabe lo que va a
            encontrar hasta que abre la tapa.
          </p>
        </div>
      </header>
    </section>
  );
}

/** Cien visitas como cien contenedores: primero las que lo encontraron desbordado, al final las casi vacías. */
function VisitGrid({ over, empty }: { over: number; empty: number }) {
  const cells = Array.from({ length: 100 }, (_, i) =>
    i < over ? "over" : i >= 100 - empty ? "empty" : "mid",
  );
  return (
    <svg className="visit-grid" viewBox="0 0 200 200" aria-hidden="true">
      {cells.map((tone, i) => {
        const x = (i % 10) * 20 + 3;
        const y = Math.floor(i / 10) * 20 + 3;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: rejilla fija de 100 celdas
          <g key={i} className={`visit-cell is-${tone}`} transform={`translate(${x} ${y})`}>
            <rect x="1" y="3" width="12" height="12" rx="2" />
            <rect x="0" y="0" width="14" height="2.4" rx="1" />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * El diagnóstico de las rutas fijas: cien visitas dibujadas por residuo (cuántas encontraron el contenedor
 * desbordado y cuántas casi vacío), las cifras del año debajo y lo que costó, ruta frente a desbordes.
 */
export function Diagnosis({ metrics }: { metrics: LandingMetrics | null }) {
  const year = metrics?.diagnosis?.year ?? 2025;
  const texOver = metrics?.diagnosis?.by_waste.TEX?.overflow_rate;
  const both = (["TEX", "ACE"] as const).map((w) => ({
    w,
    d: metrics?.diagnosis?.by_waste[w],
    f: metrics?.fixed_routes?.[w],
  }));
  const costMax = Math.max(...both.map((b) => (b.f ? b.f.cost_eur + b.f.overflow_cost_eur : 0)), 1);

  return (
    <section className="diagnosis tone-night" aria-labelledby="diagnosis-title">
      <header className="intro-head">
        <h2 id="diagnosis-title" className="heading">
          En {year}, las rutas fijas llegaron tarde a unos contenedores y en balde a otros
        </h2>
        <div className="intro-side">
          <p className="lead">
            {texOver ? `${Math.round(texOver * 100)} de cada 100 paradas de ropa` : "Muchas paradas"}{" "}
            encontraron el contenedor desbordado: ropa tirada en la acera o aceite que ya no llegó a la
            fábrica. Y a la vez el camión paraba ante contenedores casi vacíos, pagando kilómetros y horas de
            conductor para recoger casi nada.
          </p>
        </div>
      </header>
      <div className="visits" data-reveal-group>
        {both.map(({ w, d, f }) => (
          <article key={w} className="visit-card" data-reveal>
            <h3 className="visit-title">
              <WasteIcon waste={w} />
              {NAME[w]}
              <span>{d ? `${fmtInt(d.visits)} visitas en ${year}` : ""}</span>
            </h3>
            <div className="visit-body">
              <VisitGrid
                over={d ? Math.round(d.overflow_rate * 100) : 0}
                empty={d ? Math.round(d.near_empty_rate * 100) : 0}
              />
              <ul className="visit-rates">
                <li className="is-over">
                  <strong>{d ? Math.round(d.overflow_rate * 100) : "—"}</strong>
                  <span>de cada 100 paradas, el contenedor ya estaba desbordado y lo de fuera se perdió</span>
                </li>
                <li className="is-empty">
                  <strong>{d ? Math.round(d.near_empty_rate * 100) : "—"}</strong>
                  <span>de cada 100, estaba casi vacío: una parada pagada para nada</span>
                </li>
              </ul>
            </div>
            <dl className="visit-facts">
              <div>
                <dt>Kilos recogidos</dt>
                <dd>{d ? `${fmtInt(d.kg_estimated)} kg` : "—"}</dd>
              </div>
              <div>
                <dt>Recorrido</dt>
                <dd>{f ? `${fmtKm(f.km)} km` : "—"}</dd>
              </div>
              <div>
                <dt>Coste por kilo</dt>
                <dd>{f ? fmtEuroPerKg(f.cost_per_kg_with_overflows_eur) : "—"}</dd>
              </div>
            </dl>
          </article>
        ))}
      </div>

      <div className="year-cost" data-reveal-group>
        <h3 className="heading-small" data-reveal>
          Lo que costó {year}
        </h3>
        {both.map(({ w, f }) => {
          if (!f) return null;
          const total = f.cost_eur + f.overflow_cost_eur;
          return (
            <div key={w} className="year-cost-row" data-reveal>
              <p className="year-cost-name">
                <WasteIcon waste={w} />
                {NAME[w]}
              </p>
              <div className="year-cost-bar" style={{ width: `${(total / costMax) * 100}%` }}>
                <span className="is-route" style={{ flexGrow: f.cost_eur }} />
                <span className="is-over" style={{ flexGrow: f.overflow_cost_eur }} />
              </div>
              <p className="year-cost-total">{fmtEuro(total)}</p>
              <p className="year-cost-split">
                <span className="dot is-route" /> Rutas (km y conductor) {fmtEuro(f.cost_eur)}
                <span className="dot is-over" /> Desbordes {fmtEuro(f.overflow_cost_eur)}, el{" "}
                {fmtPct(f.overflow_cost_eur / total)} del total
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Un contenedor de frente, lleno hasta `level` (1 = lleno); por encima de 1 rebosa por arriba. */
function Bin({ level, tone }: { level: number; tone: "over" | "mid" | "empty" }) {
  const h = 150;
  const fill = Math.min(level, 1) * h;
  return (
    <svg className={`bin is-${tone}`} viewBox="0 0 160 200" aria-hidden="true">
      {level > 1 && (
        <g className="bin-spill">
          <ellipse cx="80" cy="44" rx="58" ry="16" />
          <ellipse cx="54" cy="34" rx="22" ry="14" />
          <ellipse cx="102" cy="30" rx="20" ry="13" />
          <ellipse cx="146" cy="186" rx="12" ry="7" />
          <ellipse cx="14" cy="188" rx="10" ry="6" />
        </g>
      )}
      <rect className="bin-level" x="24" y={44 + h - fill} width="112" height={fill} rx="4" />
      <rect className="bin-body" x="20" y="40" width="120" height="156" rx="8" />
      <rect className="bin-lid" x="12" y="28" width="136" height="12" rx="4" />
    </svg>
  );
}

/** Por qué una política fija desborda y visita vacíos a la vez: tres contenedores el día que llega el camión. */
export function Why({
  metrics,
  network,
  waste,
}: {
  metrics: LandingMetrics | null;
  network: Network;
  waste: Waste;
}) {
  const h = metrics?.diagnosis?.heterogeneity?.[waste];
  const capacity = network.containers.find((c) => c.waste === waste)?.capacity_kg ?? 0;
  const period = h?.period_days ?? (waste === "TEX" ? 14 : 28);
  const median = h ? capacity / h.kg_per_day_median : 0;
  const bins = h
    ? [
        { key: "fast", title: "El que más rápido se llena", days: h.days_to_fill_min },
        { key: "median", title: "El contenedor típico", days: median },
        { key: "slow", title: "El que más despacio se llena", days: h.days_to_fill_max },
      ]
    : [];
  const word = waste === "TEX" ? "ropa" : "aceite";
  const vehicle = waste === "TEX" ? "el camión" : "la furgoneta";

  // Los días desde la última visita: se recorren solos la primera vez que se ve la sección.
  const [day, setDay] = useState(period);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    setDay(period);
    const el = ref.current;
    if (!el || reducedMotion()) return;
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        io.disconnect();
        const t0 = performance.now();
        const step = (t: number) => {
          const k = Math.min((t - t0) / 3600, 1);
          setDay(k * period);
          if (k < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      },
      { threshold: 0.45 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [period]);
  const today = Math.round(day);

  return (
    <section ref={ref} className="why sheet sheet-over" aria-labelledby="why-title">
      <header className="intro-head">
        <h2 id="why-title" className="heading">
          {waste === "TEX" ? "El camión" : "La furgoneta"} pasa cada {period} días, pero cada contenedor se
          llena a su ritmo
        </h2>
        <div className="intro-side">
          <p className="lead">
            Tres contenedores de {word} desde que se vacían hasta que vuelve {vehicle}. Con la misma fecha
            para todos, el rápido lleva días rebosando cuando llega y el lento apenas tiene nada.
          </p>
        </div>
      </header>
      <div className="why-clock">
        <label htmlFor="why-day">
          {today >= period ? (
            <strong>
              Día {period}: llega {vehicle}
            </strong>
          ) : (
            <>
              Día <strong>{today}</strong> desde que se vaciaron
            </>
          )}
        </label>
        <input
          id="why-day"
          type="range"
          min={0}
          max={period}
          step={1}
          value={today}
          onChange={(e) => setDay(Number(e.target.value))}
          style={{ "--p": `${(day / period) * 100}%` } as CSSProperties}
        />
      </div>
      <div className="why-bins" data-reveal-group>
        {bins.map((b) => {
          const level = day / b.days;
          const tone = level > 1 ? "over" : level < 0.5 ? "empty" : "mid";
          const status =
            level > 1
              ? `Lleva ${fmtInt(Math.max(1, day - b.days))} días desbordado`
              : `Está al ${fmtPct(level)} de su capacidad`;
          return (
            <figure key={b.key} className="why-bin" data-reveal>
              <Bin level={level} tone={tone} />
              <figcaption>
                <span className="why-bin-title">{b.title}</span>
                <span className="why-bin-days">Se llena en {fmtNumber(b.days)} días</span>
                <span className={`why-bin-status is-${tone}`}>{status}</span>
              </figcaption>
            </figure>
          );
        })}
      </div>

      {h && (
        <dl className="why-facts" data-reveal-group>
          <div data-reveal>
            <dt>{h.fast_containers}</dt>
            <dd>
              contenedores se llenan antes de que vuelva {vehicle} y causan el{" "}
              {fmtPct(h.fast_share_of_overflows)} de los desbordes
            </dd>
          </div>
          <div className="is-empty" data-reveal>
            <dt>{h.slow_containers}</dt>
            <dd>
              contenedores tardan más del doble en llenarse y reciben{" "}
              {h.slow_share_of_near_empty >= 0.995
                ? "todas las visitas casi vacías"
                : `el ${fmtPct(h.slow_share_of_near_empty)} de las visitas casi vacías`}
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}
