import { BottleIcon, ShirtIcon } from "../ui";

type Facts = { total: number; by_waste: { TEX: number; ACE: number }; barrios: number };

/**
 * Portada: una plaza andaluza al atardecer a sangre. El texto va sobre un velo oscuro que cubre toda su
 * columna, para que se lea igual sobre el cielo que sobre la buganvilla. Los pétalos van aparte (Petals).
 */
export function Hero({ facts }: { facts?: Facts }) {
  return (
    <section className="hero" id="inicio" aria-labelledby="hero-title">
      <div className="hero-media">
        <img
          className="hero-photo"
          src="./landing/portada-andalucia.webp"
          alt="Una plaza andaluza al atardecer, con una torre de piedra, naranjos, una buganvilla en flor y un contenedor de ropa usada de Madre Coraje"
          width="1672"
          height="941"
          fetchPriority="high"
        />
        <span className="hero-shade" aria-hidden="true" />
      </div>
      <span className="hero-fade" aria-hidden="true" />

      <div className="hero-copy">
        <h1 id="hero-title" className="display" data-hero-line>
          Rutas diarias para la{" "}
          <span className="hero-word">
            ropa
            <ShirtIcon className="hero-icon" />
          </span>{" "}
          y el{" "}
          <span className="hero-word">
            aceite
            <BottleIcon className="hero-icon" />
          </span>
        </h1>
        <p className="lead" data-hero-line>
          Cada mañana elegimos qué contenedores de Madre Coraje en Jerez hay que vaciar y en qué orden pasar
          por ellos. Primero con sensores de llenado; después, sin sensores, estimando el llenado con el
          histórico de recogidas.
        </p>
        {facts && (
          <dl className="hero-facts" data-hero-line>
            <div>
              <dt>Contenedores de ropa</dt>
              <dd>{facts.by_waste.TEX}</dd>
            </div>
            <div>
              <dt>Contenedores de aceite</dt>
              <dd>{facts.by_waste.ACE}</dd>
            </div>
            <div>
              <dt>Barrios de Jerez</dt>
              <dd>{facts.barrios}</dd>
            </div>
            <div>
              <dt>Lunes que planificamos</dt>
              <dd>23 nov</dd>
            </div>
          </dl>
        )}
      </div>
    </section>
  );
}
