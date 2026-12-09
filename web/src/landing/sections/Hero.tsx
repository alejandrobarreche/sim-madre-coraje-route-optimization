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
      <span className="hero-fade" aria-hidden="true" />

      <div className="hero-copy">
        <h1 id="hero-title" className="display" data-hero-line>
          Ni desbordados ni <span className="hero-accent">medio vacíos</span>
        </h1>
        <p className="lead" data-hero-line>
          Madre Coraje vacía sus 90 contenedores de ropa y aceite de Jerez con rutas fijas. Proponemos decidir
          cada mañana cuáles hay que recoger y en qué orden: con sensores de llenado o estimando el llenado
          con el histórico de recogidas.
        </p>
      </div>
    </section>
  );
}
