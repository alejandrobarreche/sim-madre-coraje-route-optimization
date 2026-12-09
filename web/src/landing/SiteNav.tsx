import { type MouseEvent, useEffect, useState } from "react";
import type { Waste } from "../contracts/types";
import { reducedMotion } from "./motion";
import { Mark, WasteToggle } from "./ui";

// trazos de 24 × 24 para cada sección: un contenedor que rebosa, una señal, una ruta, una curva estimada y la app
const ICONS = {
  problema: "M5 9h14l-1.2 11H6.2zM4 9h16M9 5.5c0-1 1-1.5 2-1.5s1.5.8 2.5.8S15 4 15 4",
  sensores: "M12 20v-6M8.5 10.5a5 5 0 0 1 7 0M5.6 7.6a9 9 0 0 1 12.8 0M12 14h.01",
  ruta: "M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7",
  "sin-sensores": "M4 20h16M4 16c3 0 4-8 8-8s5 5 8 5M4 16v4",
  app: "M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM4 9h16M9 9v11",
} as const;

export const NAV = [
  { href: "#problema", label: "El problema", icon: ICONS.problema },
  { href: "#sensores", label: "Con sensores", icon: ICONS.sensores },
  { href: "#ruta", label: "La ruta", icon: ICONS.ruta },
  { href: "#sin-sensores", label: "Sin sensores", icon: ICONS["sin-sensores"] },
  { href: "#app", label: "La app", icon: ICONS.app },
];

function NavIcon({ d, className }: { d: string; className?: string }) {
  return (
    <svg className={className ?? "nav-icon"} viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const appHref = (w: Waste) => `./app.html#/plan?s=S1&w=${w}`;
// secciones sobre fondo oscuro: ahí el cristal de la barra lleva la tinta clara
const DARK = ".hero, .tone-night, .band, .route-scene";
// lo que dura la salida de la flecha antes de saltar a la app (coincide con nav-app-go en landing.css)
const LAUNCH_MS = 420;

/**
 * Barra fija de cristal líquido: marca, secciones con su icono, el residuo que se ve en toda la página y el
 * acceso a la app. La tinta cambia según el fondo que pasa por debajo. En pantallas estrechas las secciones se
 * abren en un panel desde el botón «Secciones».
 */
export function SiteNav({ waste, onWaste }: { waste: Waste; onWaste: (w: Waste) => void }) {
  const [dark, setDark] = useState(true);
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    const ids = NAV.map((item) => item.href.slice(1));
    // la sección actual es la última cuyo comienzo ya ha pasado el 40 % de la pantalla
    const update = () => {
      const line = window.innerHeight * 0.4;
      let current: string | null = null;
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) current = id;
      }
      setActive(current);
      const under = document
        .elementsFromPoint(window.innerWidth / 2, 34)
        .find((el) => el.closest("main > section, footer"));
      setDark(Boolean(under?.closest(DARK)));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    // al volver atrás desde la app el navegador puede restaurar la página con la flecha a medio animar
    const onShow = () => setLaunching(false);
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  const launch = (e: MouseEvent<HTMLAnchorElement>) => {
    // con modificadores (nueva pestaña) o sin animaciones, el enlace se comporta como siempre
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reducedMotion()) return;
    e.preventDefault();
    setLaunching(true);
    window.setTimeout(() => window.location.assign(appHref(waste)), LAUNCH_MS);
  };

  const links = (onPick?: () => void) =>
    NAV.map((item) => {
      const current = active === item.href.slice(1);
      return (
        <li key={item.href}>
          <a
            href={item.href}
            className={current ? "is-active" : undefined}
            aria-current={current ? "location" : undefined}
            onClick={onPick}
          >
            <NavIcon d={item.icon} />
            <span className="nav-label">{item.label}</span>
          </a>
        </li>
      );
    });

  return (
    <header className={dark ? "site-nav is-dark" : "site-nav"}>
      <a className="nav-brand" href="#inicio" aria-label="Vuelta, inicio">
        <Mark size={24} />
        <span>Vuelta</span>
      </a>
      <nav className="nav-links" aria-label="Secciones">
        <ul>{links()}</ul>
      </nav>
      <div className="nav-end">
        <WasteToggle value={waste} onChange={onWaste} label="Residuo que se ve en la página" />
        <button
          type="button"
          className="nav-menu"
          aria-expanded={open}
          aria-controls="nav-sheet"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Cerrar" : "Secciones"}
        </button>
        <a className={launching ? "nav-app is-launching" : "nav-app"} href={appHref(waste)} onClick={launch}>
          Abrir la app
          <span className="nav-app-arrow" aria-hidden="true">
            <NavIcon d="M5 12h14M13 6l6 6-6 6" className="nav-app-icon" />
          </span>
        </a>
      </div>
      {open && (
        <nav id="nav-sheet" className="nav-sheet" aria-label="Secciones">
          <ul>
            {links(() => setOpen(false))}
            <li className="nav-sheet-app">
              <a href={appHref(waste)}>Abrir la app</a>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
