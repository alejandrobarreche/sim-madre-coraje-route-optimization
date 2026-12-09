import type { ReactNode } from "react";
import type { Scenario, Waste } from "../contracts/types";
import { type Route, toHash, type View } from "../lib/route";
import { Toggle } from "./Segmented";

// trazos de 24 × 24, los mismos que dibuja la barra de la web
const NAV: { view: View; label: string; icon: string }[] = [
  {
    view: "plan",
    label: "Plan del día",
    icon: "M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7",
  },
  {
    view: "conductor",
    label: "Hoja del conductor",
    icon: "M7 3.5h10a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5zM9 8.5h6M9 12h6M9 15.5h3.5",
  },
  {
    view: "comparar",
    label: "Comparar",
    icon: "M12 4v16M5 20h14M7 7l-3 6.5h6zM17 7l-3 6.5h6zM7 7h10",
  },
];

export function Icon({ d, className }: { d: string; className?: string }) {
  return (
    <svg className={className ?? "nav-icon"} viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function Mark({ size = 24 }: { size?: number }) {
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
      <circle cx="32" cy="32" r="9" fill="var(--action)" />
    </svg>
  );
}

function WasteGlyph({ waste }: { waste: Waste }) {
  return (
    <svg className="waste-icon" viewBox="0 0 24 24" aria-hidden="true">
      {waste === "TEX" ? (
        <path d="M8.5 3 3.5 5.8 2 10.6l3.2 1.4V21h13.6v-9l3.2-1.4-1.5-4.8L15.5 3c-.6 1.6-1.9 2.6-3.5 2.6S9.1 4.6 8.5 3z" />
      ) : (
        <>
          <path d="M10 2h4v3.2l2.4 2.6V20a2 2 0 0 1-2 2H9.6a2 2 0 0 1-2-2V7.8L10 5.2z" />
          <path className="waste-icon-drop" d="M12 10.5c1.3 1.7 2 2.8 2 3.7a2 2 0 0 1-4 0c0-.9.7-2 2-3.7z" />
        </>
      )}
    </svg>
  );
}

/**
 * Barra superior de cristal, como la de la web: la marca vuelve a la portada, las tres vistas en el centro y,
 * a la derecha, el escenario (en las vistas de un solo plan) y el residuo.
 */
export function Shell(props: { route: Route; navigate: (r: Partial<Route>) => void; children: ReactNode }) {
  const { route, navigate } = props;
  return (
    <div className="frame">
      <header className="app-nav">
        <a className="nav-brand" href="./" aria-label="Vuelta, volver a la web">
          <Mark />
          <span>Vuelta</span>
        </a>
        <nav className="nav-links" aria-label="Vistas">
          <ul>
            {NAV.map((item) => (
              <li key={item.view}>
                <a
                  href={toHash({ ...route, view: item.view })}
                  aria-current={route.view === item.view ? "page" : undefined}
                >
                  <Icon d={item.icon} />
                  <span className="nav-label">{item.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="nav-end">
          {route.view !== "comparar" && (
            <Toggle<Scenario>
              label="Escenario"
              value={route.scenario}
              onChange={(scenario) => navigate({ scenario })}
              options={[
                { value: "S1", label: "Con sensores" },
                { value: "S2", label: "Sin sensores" },
              ]}
            />
          )}
          <Toggle<Waste>
            label="Residuo"
            value={route.waste}
            onChange={(waste) => navigate({ waste })}
            options={[
              { value: "TEX", label: "Ropa", icon: <WasteGlyph waste="TEX" /> },
              { value: "ACE", label: "Aceite", icon: <WasteGlyph waste="ACE" /> },
            ]}
          />
        </div>
      </header>
      <main className="sheet">{props.children}</main>
    </div>
  );
}
