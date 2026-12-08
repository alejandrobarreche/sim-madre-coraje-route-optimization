const BIN = "./landing/contenedor-madre-coraje.webp";
// la sombra se desvanece al alejarse de las patas
const BIN_SHADOW_MASK = `url(${BIN}), linear-gradient(to top, #000 0%, rgb(0 0 0 / 0.85) 45%, rgb(0 0 0 / 0.3) 80%, transparent 100%)`;

/**
 * Portada: un contenedor de Madre Coraje en una plaza andaluza, en capas (cielo, sol, plaza sin cielo y
 * contenedor con sus sombras). El sol es luz, no una forma: un núcleo blanco con su halo, en modo trama
 * sobre el cielo y tapado por los árboles. Al bajar, la portada se queda un momento mientras el sol se
 * pone; la buganvilla cuelga de la esquina de arriba y sigue por encima de la sección siguiente.
 */
export function Hero() {
  return (
    <section className="hero" id="inicio" aria-labelledby="hero-title">
      <span className="hero-vine" aria-hidden="true">
        <img src="./landing/flora/enredadera.webp" alt="" width="1000" height="2020" />
      </span>

      <div className="hero-copy">
        <h1 id="hero-title" className="display" data-hero-line>
          Recoger solo lo que está lleno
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

      <div className="hero-scene">
        <img className="hero-sky" src="./landing/cielo.webp" alt="" width="1434" height="1300" />
        <span className="hero-sun" aria-hidden="true" />
        <img
          className="hero-plaza"
          src="./landing/plaza-jerez.webp"
          alt="Una plaza andaluza con naranjos y una torre de piedra al atardecer"
          width="1434"
          height="1300"
          fetchPriority="high"
        />
        <div className="hero-bin-wrap">
          {/* sombras en el suelo: la oscuridad bajo la caja, el contacto de las patas y la sombra
              larga que el sol bajo de la izquierda estira hacia la derecha, con la silueta del contenedor */}
          <span className="hero-bin-under" aria-hidden="true" />
          <span
            className="hero-bin-cast"
            aria-hidden="true"
            style={{ maskImage: BIN_SHADOW_MASK, WebkitMaskImage: BIN_SHADOW_MASK }}
          />
          <span className="hero-bin-contact" aria-hidden="true" />
          <img
            className="hero-bin"
            src={BIN}
            alt="Contenedor de ropa usada de Madre Coraje"
            width="1194"
            height="1396"
            fetchPriority="high"
          />
        </div>
      </div>

      <div className="hero-foot">
        <a className="scroll-cue" href="#problema">
          <span aria-hidden="true">↓</span> Descubre más
        </a>
      </div>
    </section>
  );
}
