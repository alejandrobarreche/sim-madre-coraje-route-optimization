import { type MouseEvent, useEffect, useState } from "react";
import { reducedMotion } from "./motion";
import { Mark } from "./ui";

export const NAV = [
  { href: "#problema", label: "El problema" },
  { href: "#sensores", label: "Con sensores" },
  { href: "#ruta", label: "La ruta" },
  { href: "#sin-sensores", label: "Sin sensores" },
  { href: "#app", label: "La app" },
];

const APP = "./app.html#/plan?s=S1&w=TEX";
// lo que tarda el botón en rellenarse antes de saltar a la app (la transición de .nav-app en landing.css)
const LAUNCH_MS = 220;

/**
 * Barra fija y transparente: marca, secciones agrupadas en un carril (la actual sobre el fondo de la
 * página) y el acceso a la app.
 * En pantallas estrechas las secciones se abren en un panel desde el botón «Secciones».
 */
export function SiteNav() {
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
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    // al volver atrás desde la app el navegador puede restaurar la página con el botón aún relleno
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
    window.setTimeout(() => window.location.assign(APP), LAUNCH_MS);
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
            {item.label}
          </a>
        </li>
      );
    });

  return (
    <header className="site-nav">
      <a className="nav-brand" href="#inicio" aria-label="Vuelta, inicio">
        <Mark size={24} />
        <span>Vuelta</span>
      </a>
      <nav className="nav-links" aria-label="Secciones">
        <ul>{links()}</ul>
      </nav>
      <div className="nav-end">
        <button
          type="button"
          className="nav-menu"
          aria-expanded={open}
          aria-controls="nav-sheet"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Cerrar" : "Secciones"}
        </button>
        <a className={launching ? "nav-app is-launching" : "nav-app"} href={APP} onClick={launch}>
          Abrir la app
        </a>
      </div>
      {open && (
        <nav id="nav-sheet" className="nav-sheet" aria-label="Secciones">
          <ul>
            {links(() => setOpen(false))}
            <li className="nav-sheet-app">
              <a href={APP}>Abrir la app</a>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
