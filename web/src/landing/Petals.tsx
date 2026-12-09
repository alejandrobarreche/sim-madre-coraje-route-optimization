import { useEffect, useRef } from "react";

type Piece = {
  kind: "petal" | "flower";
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
  hue: number;
  color: string;
  light: string;
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Una bráctea de buganvilla: una hoja ancha con la punta redondeada, más clara en el centro. */
function bract(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, light: string) {
  const g = ctx.createRadialGradient(0, -h * 0.05, 0, 0, 0, h * 0.6);
  g.addColorStop(0, light);
  g.addColorStop(1, color);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -h / 2);
  ctx.bezierCurveTo(w * 0.62, -h / 2, w * 0.55, h * 0.28, 0, h / 2);
  ctx.bezierCurveTo(-w * 0.55, h * 0.28, -w * 0.62, -h / 2, 0, -h / 2);
  ctx.fill();
}

function draw(ctx: CanvasRenderingContext2D, p: Piece, t: number, fade: number) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  ctx.globalAlpha = (p.z > 1.3 ? 0.62 : 0.88) * fade;
  if (p.z > 1.3) ctx.filter = "blur(1.4px)";
  if (p.kind === "petal") {
    // el giro sobre sí misma: la anchura aparente oscila como una hoja que da vueltas al caer
    ctx.scale(1, Math.max(Math.abs(Math.cos(t * p.flipSpeed + p.flip)), 0.12));
    bract(ctx, p.size, p.size * 1.15, p.color, p.light);
  } else {
    // la flor entera: tres brácteas alrededor de un ramillete blanco; se inclina en lugar de voltearse
    ctx.scale(1, 0.75 + 0.25 * Math.abs(Math.cos(t * p.flipSpeed * 0.5 + p.flip)));
    const w = p.size * 0.62;
    const h = p.size * 0.72;
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate((i * 2 * Math.PI) / 3);
      ctx.translate(0, -h * 0.42);
      bract(ctx, w, h, p.color, p.light);
      ctx.restore();
    }
    ctx.fillStyle = `hsl(${p.hue + 30} 70% 92%)`;
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * Math.PI) / 3 + Math.PI / 3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * p.size * 0.08, Math.sin(a) * p.size * 0.08, p.size * 0.065, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Flores de buganvilla y sus pétalos que caen por delante del texto de la portada, más densos a la izquierda
 * (bajo la buganvilla de la foto) y cada vez más escasos hacia la torre. El lienzo es fijo y va por encima de
 * las secciones; se desvanece al bajar, antes de llegar al diagnóstico, y deja de dibujarse cuando no se ve.
 * Nada con movimiento reducido.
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
    const max = phone ? 9 : 22;
    const scale = phone ? 0.6 : 1;
    const pieces: Piece[] = [];
    // más a la izquierda que a la derecha: un azar uniforme elevado a 1,6
    const column = () => rand(0, 1) ** 1.6 * 0.66 - 0.04;
    const spawn = (anywhere: boolean): Piece => {
      const flower = Math.random() < 0.28;
      const z = rand(0.6, 1.5);
      const hue = rand(326, 338);
      return {
        kind: flower ? "flower" : "petal",
        x: column() * width,
        y: anywhere ? rand(-0.05, 0.9) * height : rand(-0.12, -0.02) * height,
        z,
        vx: rand(4, 16) * z * scale,
        vy: (flower ? rand(18, 34) : rand(26, 54)) * z,
        size: (flower ? rand(30, 42) : rand(16, 26)) * z * scale,
        angle: rand(0, Math.PI * 2),
        spin: flower ? rand(-0.5, 0.5) : rand(-1.2, 1.2),
        flip: rand(0, Math.PI * 2),
        flipSpeed: rand(1.2, 3),
        sway: rand(12, 26) * scale,
        swayPhase: rand(0, Math.PI * 2),
        hue,
        color: `hsl(${hue} 78% ${rand(36, 44)}%)`,
        light: `hsl(${hue + 4} 90% ${rand(54, 62)}%)`,
      };
    };
    for (let i = 0; i < Math.round(max * 0.7); i++) pieces.push(spawn(true));

    const opacity = () => {
      const v = window.scrollY / height;
      return Math.min(Math.max((0.8 - v) / 0.4, 0), 1);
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
      if (nextSpawn <= 0 && pieces.length < max) {
        pieces.push(spawn(false));
        nextSpawn = rand(0.35, 0.9);
      }
      ctx.clearRect(0, 0, width, height);
      // se apagan al llegar a la torre y al contenedor: el lado derecho de la foto queda limpio
      const edge = width * 0.74;
      for (let i = pieces.length - 1; i >= 0; i--) {
        const p = pieces[i];
        if (!p) continue;
        p.x += (p.vx + Math.cos(t * 0.9 + p.swayPhase) * p.sway) * dt;
        p.y += p.vy * dt;
        p.angle += p.spin * dt;
        if (p.y > height + 60 || p.x > edge) {
          pieces.splice(i, 1);
          continue;
        }
        draw(ctx, p, t, Math.min((edge - p.x) / (width * 0.14), 1));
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
