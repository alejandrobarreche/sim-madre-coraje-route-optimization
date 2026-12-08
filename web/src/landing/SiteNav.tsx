import { useEffect, useState } from "react";
import { Mark } from "./ui";

export const NAV = [
  { href: "#problema", label: "El problema" },
  { href: "#sensores", label: "Con sensores" },
  { href: "#ruta", label: "La ruta" },
  { href: "#sin-sensores", label: "Sin sensores" },
  { href: "#app", label: "La app" },
];

const APP = "./app.html#/plan?s=S1&w=TEX";

/**
 * Barra fija de cristal que acompaña toda la página: marca, secciones (con la actual resaltada) y la app.
 * Sobre la portada el cristal es oscuro y el texto blanco.
 * En pantallas estrechas las secciones se abren en un panel desde el botón «Secciones».
 */
export function SiteNav() {
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [onDark, setOnDark] = useState(true);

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
      // oscura mientras haya azul noche detrás: la portada y el diagnóstico hasta que empieza a aclararse
      const diag = document.getElementById("problema");
      if (diag) {
        const fade = Number.parseFloat(getComputedStyle(diag).paddingBottom) || 0;
        setOnDark(diag.getBoundingClientRect().bottom - fade * 0.6 > 40);
      } else setOnDark(window.scrollY < window.innerHeight * 0.8);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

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
    <header className={onDark ? "site-nav is-on-dark" : "site-nav"}>
      <a className="nav-brand glass" href="#inicio" aria-label="Vuelta, inicio">
        <Mark size={26} />
        <span>Vuelta</span>
      </a>
      <nav className="nav-links glass" aria-label="Secciones">
        <ul>{links()}</ul>
      </nav>
      <div className="nav-end">
        <button
          type="button"
          className="nav-menu glass"
          aria-expanded={open}
          aria-controls="nav-sheet"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Cerrar" : "Secciones"}
        </button>
        <a className="button button-small nav-app" href={APP}>
          Abrir la app
        </a>
      </div>
      {open && (
        <nav id="nav-sheet" className="nav-sheet glass" aria-label="Secciones">
          <ul>
            {links(() => setOpen(false))}
            <li className="nav-sheet-app">
              <a href={APP}>Abrir la app →</a>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
