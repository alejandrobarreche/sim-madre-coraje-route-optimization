import { useEffect, useRef } from "react";

type Petal = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  flip: number;
  flipSpeed: number;
  sway: number;
  swayPhase: number;
  color: string;
  light: string;
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Una bráctea de buganvilla: una hoja ancha con la punta redondeada, más clara en el centro. */
function drawPetal(ctx: CanvasRenderingContext2D, p: Petal, t: number, fade: number) {
  const w = p.size;
  const h = p.size * 1.15;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  // el giro sobre sí misma: la anchura aparente oscila como una hoja que da vueltas al caer
  ctx.scale(1, Math.max(Math.abs(Math.cos(t * p.flipSpeed + p.flip)), 0.12));
  ctx.globalAlpha = (p.z > 1.3 ? 0.7 : 0.92) * fade;
  if (p.z > 1.3) ctx.filter = "blur(1.6px)";
  const g = ctx.createRadialGradient(0, -h * 0.05, 0, 0, 0, h * 0.6);
  g.addColorStop(0, p.light);
  g.addColorStop(1, p.color);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -h / 2);
  ctx.bezierCurveTo(w * 0.62, -h / 2, w * 0.55, h * 0.28, 0, h / 2);
  ctx.bezierCurveTo(-w * 0.55, h * 0.28, -w * 0.62, -h / 2, 0, -h / 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Unos pocos pétalos que caen de la buganvilla de arriba a la izquierda, sin pasar de la mitad izquierda
 * de la pantalla. El lienzo es fijo
 * y va por encima de las secciones, así que siguen cayendo sobre la sección que sube al empezar a bajar; se
 * desvanecen antes de que los datos queden arriba y dejan de dibujarse cuando no se ven. Nada con movimiento
 * reducido.
 */
export function Petals() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let width = 0;
    let height = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const phone = width < 760;
    const max = phone ? 5 : 12;
    const scale = phone ? 0.55 : 1;
    const petals: Petal[] = [];
    const spawn = (anywhere: boolean): Petal => {
      const z = rand(0.55, 1.5);
      const hue = rand(326, 338);
      return {
        x: anywhere ? rand(0, 0.34) * width : rand(-0.04, 0.3) * width,
        y: anywhere ? rand(-0.05, 0.9) * height : rand(-0.06, 0.3) * height,
        z,
        vx: rand(3, 14) * z * scale,
        vy: rand(26, 54) * z,
        size: rand(18, 28) * z * scale,
        angle: rand(0, Math.PI * 2),
        spin: rand(-1.2, 1.2),
        flip: rand(0, Math.PI * 2),
        flipSpeed: rand(1.2, 3),
        sway: rand(10, 22) * scale,
        swayPhase: rand(0, Math.PI * 2),
        color: `hsl(${hue} 78% ${rand(36, 44)}%)`,
        light: `hsl(${hue + 4} 90% ${rand(52, 60)}%)`,
      };
    };
    for (let i = 0; i < Math.round(max * 0.6); i++) petals.push(spawn(true));

    // los pétalos cruzan el telón mientras sube y se apagan antes de que los datos queden arriba
    const opacity = () => {
      const v = window.scrollY / height;
      return Math.min(Math.max((1.05 - v) / 0.45, 0), 1);
    };

    let raf = 0;
    let last = performance.now();
    let nextSpawn = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const alpha = opacity();
      canvas.style.opacity = String(alpha);
      if (alpha === 0) return;
      const t = now / 1000;
      nextSpawn -= dt;
      if (nextSpawn <= 0 && petals.length < max) {
        petals.push(spawn(false));
        nextSpawn = rand(0.6, 1.3);
      }
      ctx.clearRect(0, 0, width, height);
      // solo por la izquierda, bajo la buganvilla: se desvanecen antes de la mitad de la pantalla
      const edge = width * 0.5;
      for (let i = petals.length - 1; i >= 0; i--) {
        const p = petals[i];
        if (!p) continue;
        p.x += (p.vx + Math.cos(t * 0.9 + p.swayPhase) * p.sway) * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        if (p.y > height + 40 || p.x > edge) {
          petals.splice(i, 1);
          continue;
        }
        drawPetal(ctx, p, t, Math.min((edge - p.x) / (width * 0.12), 1));
      }
    };
    raf = requestAnimationFrame(frame);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas className="petals" ref={ref} />;
}
