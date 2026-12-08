import { useEffect, useState } from "react";
import { Mark } from "../ui";

type Credit = { file: string; title: string; creator: string; license: string; page: string };

const REPO = "https://github.com/alejandrobarreche/sim-madre-coraje-route-optimization";

export function Footer() {
  const [credits, setCredits] = useState<Credit[]>([]);
  useEffect(() => {
    fetch("./landing/credits.json")
      .then((r) => (r.ok ? (r.json() as Promise<Credit[]>) : []))
      .then(setCredits)
      .catch(() => setCredits([]));
  }, []);

  return (
    <footer className="footer">
      <div className="footer-mark" data-reveal-group>
        <span data-reveal>
          <Mark size={240} />
        </span>
        <h2 id="footer-title" className="footer-word" data-reveal>
          {/* buganvilla como la de la portada: cuelga desde arriba del pie por detrás de «elta» */}
          <span className="footer-vine" aria-hidden="true">
            <img
              src="./landing/flora/enredadera-corta.webp"
              alt=""
              width="1000"
              height="961"
              loading="lazy"
            />
          </span>
          Vuelta
        </h2>
      </div>
      <div className="footer-cols">
        <nav aria-label="Enlaces del proyecto">
          <p className="footer-head">El proyecto</p>
          <ul>
            <li>
              <a className="footer-link" href="./app.html#/plan?s=S1&w=TEX">
                La app
              </a>
            </li>
            {/* la documentación de Quarto solo existe en GitHub Pages, bajo /docs/ */}
            <li>
              <a className="footer-link" href="./docs/report/">
                Informe técnico
              </a>
            </li>
            <li>
              <a className="footer-link" href="./docs/slides/">
                Slides de la exposición
              </a>
            </li>
            <li>
              <a className="footer-link" href={REPO}>
                Código en GitHub
              </a>
            </li>
            <li>
              <a className="footer-link" href={`${REPO}#readme`}>
                Cómo se ejecuta y supuestos
              </a>
            </li>
          </ul>
        </nav>
        <div>
          <p className="footer-head">El caso</p>
          <p>
            Madre Coraje, delegación de Jerez. Red ficticia de 60 contenedores de ropa y 30 de aceite; datos
            sintéticos con fines docentes.
          </p>
        </div>
        <div>
          <p className="footer-head">La asignatura</p>
          <p>Simulación de Sistemas Logísticos · 4.º de Ingeniería Matemática · UAX · 2026</p>
        </div>
        <div className="footer-credits">
          <p className="footer-head">Imágenes</p>
          <p>
            La plaza de la portada, las plantas y los geranios son imágenes generadas con IA. Calles: ©
            colaboradores de{" "}
            <a className="footer-link" href="https://www.openstreetmap.org/copyright">
              OpenStreetMap
            </a>
            , ODbL.{" "}
            {credits.map((c, i) => (
              <span key={c.file}>
                <a className="footer-link" href={c.page}>
                  {c.title}
                </a>
                , {c.creator}, {c.license}
                {i < credits.length - 1 ? ". " : ", vía Wikimedia Commons."}
              </span>
            ))}
          </p>
        </div>
      </div>
    </footer>
  );
}
