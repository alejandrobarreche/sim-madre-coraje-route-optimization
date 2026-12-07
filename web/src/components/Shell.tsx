import { type ReactNode, useState } from "react";
import type { Source } from "../lib/data";
import { fmtDay } from "../lib/format";
import { type Route, toHash, type View } from "../lib/route";
import { tokens } from "../styles/tokens";

const NAV: { view: View; label: string; icon: ReactNode }[] = [
  {
    view: "plan",
    label: "Plan del día",
    icon: (
      <path d="M2.5 4.5 6 3l4 1.5L13.5 3v8.5L10 13l-4-1.5L2.5 13zM6 3v8.5M10 4.5V13" strokeLinejoin="round" />
    ),
  },
  {
    view: "conductor",
    label: "Hoja del conductor",
    icon: (
      <path d="M5 2.5h6a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM6.5 5.5h3M6.5 8h3M6.5 10.5h2" />
    ),
  },
  {
    view: "comparar",
    label: "Comparar escenarios",
    icon: <path d="M8 2.5v11M3 13.5h10M4.5 5 2.5 9.5h4zM11.5 5l-2 4.5h4zM4.5 5h7" strokeLinejoin="round" />,
  },
];

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      aria-hidden
    >
      {children}
    </svg>
  );
}

function Nav({ route, onPick }: { route: Route; onPick?: () => void }) {
  return (
    <nav aria-label="Secciones">
      {NAV.map((item) => (
        <a
          key={item.view}
          href={toHash({ ...route, view: item.view })}
          className="nav-item"
          aria-current={route.view === item.view ? "page" : undefined}
          onClick={onPick}
        >
          <Icon>{item.icon}</Icon>
          {item.label}
        </a>
      ))}
    </nav>
  );
}

/** Vuelta a la portada del trabajo (index.html), la web desde la que se entra a la app. */
function BackToSite() {
  return (
    <a className="nav-item back-link" href="./">
      <Icon>
        <path d="M9.5 3.5 5 8l4.5 4.5M5.5 8H13" strokeLinecap="round" strokeLinejoin="round" />
      </Icon>
      Volver a la web
    </a>
  );
}

function Mark() {
  return (
    <a className="mark" href={toHash({ view: "plan", scenario: "S1", waste: "TEX" })}>
      <img src="./logo.svg" alt="" width={28} height={28} />
      <span>{tokens.brand.name}</span>
    </a>
  );
}

export function Shell(props: { route: Route; source: Source | null; date: string; children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { route, source, date } = props;
  return (
    <div className="frame">
      <aside className="sidebar">
        <Mark />
        <div className="scope">
          <span className="scope-name">Delegación de Jerez</span>
          <span className="scope-meta">60 contenedores de textil · 30 de aceite</span>
        </div>
        <Nav route={route} />
        <div className="sidebar-foot">
          <BackToSite />
          <p>{tokens.brand.tagline}</p>
          <p className="faint">Caso Madre Coraje · datos sintéticos con fines docentes</p>
        </div>
      </aside>
      <header className="topbar">
        <button
          type="button"
          className="menu-button"
          aria-expanded={menuOpen}
          aria-controls="phone-menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Icon>
            <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />
          </Icon>
          <span className="sr-only">Menú</span>
        </button>
        <span className="topbar-mark">
          <Mark />
        </span>
        <p className="topbar-date">
          <span className="status-dot" aria-hidden /> {date ? `${fmtDay(date)} de 2026` : "—"} · lecturas de
          las 06:00
        </p>
        {source && (
          <span className="topbar-source" title="En vivo: API FastAPI. Estático: results/*.json publicados">
            {source === "live" ? "Datos en vivo" : "Datos publicados"}
          </span>
        )}
      </header>
      {menuOpen && (
        <div className="phone-menu" id="phone-menu">
          <div className="scope">
            <span className="scope-name">Delegación de Jerez</span>
            <span className="scope-meta">60 contenedores de textil · 30 de aceite</span>
          </div>
          <Nav route={route} onPick={() => setMenuOpen(false)} />
          <BackToSite />
        </div>
      )}
      <main className="sheet">{props.children}</main>
    </div>
  );
}
