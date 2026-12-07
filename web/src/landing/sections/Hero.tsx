import { useEffect, useRef } from "react";

const BIN = "./landing/contenedor-madre-coraje.webp";
// la sombra se desvanece al alejarse de las patas
const BIN_SHADOW_MASK = `url(${BIN}), linear-gradient(to top, #000 0%, rgb(0 0 0 / 0.85) 45%, rgb(0 0 0 / 0.3) 80%, transparent 100%)`;

/**
 * Portada: un contenedor de Madre Coraje en una plaza andaluza, en capas a distinta profundidad (cielo,
 * sol de albero, plaza sin cielo y contenedor con sus sombras) dentro de una escena con perspectiva: el sol queda
 * detrás de los árboles y de la torre, y lo que pisa el suelo se mueve junto.
 * Con ratón la escena gira unos grados y cada capa se desplaza según su distancia. Una buganvilla cae
 * desde la esquina de arriba a la izquierda por detrás del título.
 */
export function Hero() {
  const sceneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scene = sceneRef.current;
    const hero = scene?.closest<HTMLElement>(".hero");
    const fine = window.matchMedia("(pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!scene || !hero || !fine || reduced) return;
    const onMove = (e: PointerEvent) => {
      const r = hero.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      scene.style.setProperty("--ry", `${(x * 9).toFixed(2)}deg`);
      scene.style.setProperty("--rx", `${(-y * 5).toFixed(2)}deg`);
    };
    const onLeave = () => {
      scene.style.setProperty("--ry", "0deg");
      scene.style.setProperty("--rx", "0deg");
    };
    hero.addEventListener("pointermove", onMove);
    hero.addEventListener("pointerleave", onLeave);
    return () => {
      hero.removeEventListener("pointermove", onMove);
      hero.removeEventListener("pointerleave", onLeave);
    };
  }, []);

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

      <div className="hero-scene" ref={sceneRef}>
        <div className="hero-stage">
          <div className="hero-layer hero-layer-sky">
            <img className="hero-sky" src="./landing/cielo.webp" alt="" width="1434" height="1300" />
          </div>
          <div className="hero-layer hero-layer-sun">
            <span className="hero-disc" aria-hidden="true" />
          </div>
          <div className="hero-layer hero-layer-back">
            <img
              className="hero-plaza"
              src="./landing/plaza-jerez.webp"
              alt="Una plaza andaluza con naranjos y una torre de piedra al atardecer"
              width="1434"
              height="1300"
              fetchPriority="high"
            />
          </div>
          <div className="hero-layer hero-layer-front">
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
