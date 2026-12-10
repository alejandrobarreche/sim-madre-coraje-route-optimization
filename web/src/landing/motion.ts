import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Capa de movimiento: desplazamiento suave con rueda (nunca en táctil ni con movimiento reducido),
 * entradas escalonadas de cada sección y el obturador circular de la foto de Centro.
 */
export function setupMotion(root: HTMLElement): () => void {
  const cleanups: (() => void)[] = [];
  const reduced = reducedMotion();
  const touch = window.matchMedia("(pointer: coarse)").matches;

  if (!reduced && !touch) {
    const lenis = new Lenis({ lerp: 0.12 });
    lenis.on("scroll", ScrollTrigger.update);
    const raf = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);
    const onAnchor = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
      const hash = link?.getAttribute("href");
      if (!hash || hash.length < 2 || hash.startsWith("#/")) return;
      const target = document.querySelector(hash);
      if (!target) return;
      event.preventDefault();
      // la barra es opaca: la sección empieza debajo de ella, no tapada
      const bar = document.querySelector(".site-nav")?.getBoundingClientRect().height ?? 0;
      lenis.scrollTo(target as HTMLElement, { offset: -bar });
      history.replaceState(null, "", hash);
    };
    root.addEventListener("click", onAnchor);
    cleanups.push(() => {
      root.removeEventListener("click", onAnchor);
      gsap.ticker.remove(raf);
      lenis.destroy();
    });
  }

  // las fuentes y las fotos cambian la altura de la página después de crear los disparadores
  let refreshTimer = 0;
  const refresh = () => {
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 120);
  };
  const resizeObserver = new ResizeObserver(refresh);
  resizeObserver.observe(root);
  document.fonts?.ready.then(refresh);
  window.addEventListener("load", refresh);
  cleanups.push(() => {
    resizeObserver.disconnect();
    window.removeEventListener("load", refresh);
    window.clearTimeout(refreshTimer);
  });

  const ctx = gsap.context(() => {
    if (reduced) return;
    // cada sección entra en cuanto la página ha llegado hasta ella, aunque se pase de largo de un salto
    const groups = gsap.utils.toArray<HTMLElement>("[data-reveal-group]").flatMap((section) => {
      const parts = section.querySelectorAll<HTMLElement>("[data-reveal]");
      if (!parts.length) return [];
      // nunca invisible: si el script falla o se salta la sección, el texto ya se lee
      const tween = gsap.from(parts, {
        y: 28,
        opacity: 0.25,
        duration: 0.7,
        ease: "power3.out",
        stagger: { each: 0.06, amount: Math.min(0.45, parts.length * 0.06) },
        paused: true,
      });
      return [{ section, tween, done: false }];
    });
    let reach = 0;
    const reveal = () => {
      // al final de la página no se puede bajar más: lo que quede por entrar entra ya
      const bottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
      reach = bottom ? Number.POSITIVE_INFINITY : Math.max(reach, window.scrollY + window.innerHeight * 0.8);
      for (const g of groups) {
        if (g.done || g.section.getBoundingClientRect().top + window.scrollY > reach) continue;
        g.done = true;
        g.tween.play();
      }
    };
    window.addEventListener("scroll", reveal, { passive: true });
    reveal();
    cleanups.push(() => window.removeEventListener("scroll", reveal));
    for (const shutter of gsap.utils.toArray<HTMLElement>("[data-shutter]")) {
      const picture = shutter.querySelector("img");
      gsap.fromTo(
        shutter,
        { clipPath: "circle(18% at 50% 50%)" },
        {
          clipPath: "circle(75% at 50% 50%)",
          ease: "none",
          scrollTrigger: { trigger: shutter, start: "top 85%", end: "center 45%", scrub: 0.6 },
        },
      );
      if (picture) {
        gsap.fromTo(
          picture,
          { scale: 1.07 },
          {
            scale: 1,
            ease: "none",
            scrollTrigger: { trigger: shutter, start: "top bottom", end: "bottom top", scrub: 0.6 },
          },
        );
      }
    }
  }, root);
  cleanups.push(() => ctx.revert());

  return () => {
    for (const fn of cleanups) fn();
  };
}

export { gsap, ScrollTrigger };
