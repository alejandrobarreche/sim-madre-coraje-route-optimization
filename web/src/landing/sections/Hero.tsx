/**
 * Portada: una plaza andaluza al atardecer a sangre, con el texto en blanco sobre un degradado oscuro.
 * Los pétalos que caen de la buganvilla van aparte (Petals), por encima de toda la página.
 */
export function Hero() {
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

      <div className="hero-copy">
        <h1 id="hero-title" className="display" data-hero-line>
          Recoger solo lo que está <span className="hero-accent">lleno</span>
        </h1>
        <p className="lead" data-hero-line>
          Vuelta decide cada mañana qué contenedores de ropa y aceite de Madre Coraje hay que vaciar en Jerez,
          y en qué orden. Con sensores y sin ellos.
        </p>
        <div className="actions" data-hero-line>
          <a className="button" href="#ruta">
            Ver la ruta del lunes 23 <span aria-hidden="true">→</span>
          </a>
          <a className="text-link" href="./app.html#/plan?s=S1&w=TEX">
            Abrir la app
          </a>
        </div>
      </div>

      <div className="hero-foot">
        <a className="scroll-cue" href="#problema">
          <span className="scroll-pill" aria-hidden="true">
            <span className="scroll-arrow">↓</span>
          </span>
          Descubre más
        </a>
      </div>
    </section>
  );
}
