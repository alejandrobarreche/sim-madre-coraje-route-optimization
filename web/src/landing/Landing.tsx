import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Waste } from "../contracts/types";
import { buildLegs, collectedBy, type LatLng, momentAt } from "../lib/journey";
import { type LandingData, loadLanding } from "./data";
import { gsap, reducedMotion, ScrollTrigger, setupMotion } from "./motion";
import { Petals } from "./Petals";
import type { PlanetScene } from "./planet";
import { SiteNav, type TabId, tabFromHash } from "./SiteNav";
import { Compare } from "./sections/Compare";
import { Constraints } from "./sections/Constraints";
import { Estimation } from "./sections/Estimation";
import { Hero } from "./sections/Hero";
import { Rule, SensorIntro } from "./sections/Model";
import { Diagnosis, NetworkIntro, Why } from "./sections/Problem";
import { RouteScene, Shift } from "./sections/RouteScene";

const SHIFT_START = 480;
const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);

export function Landing() {
  const [data, setData] = useState<LandingData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [waste, setWaste] = useState<Waste>("TEX");
  const [minute, setMinute] = useState(SHIFT_START);
  const [tab, setTab] = useState<TabId>(() => tabFromHash(window.location.hash));
  const rootRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<PlanetScene | null>(null);
  const wasteRef = useRef<Waste>("TEX");

  useEffect(() => {
    const onHash = () => setTab(tabFromHash(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // cada pestaña empieza arriba
  // biome-ignore lint/correctness/useExhaustiveDependencies: se ejecuta al cambiar de pestaña
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  useEffect(() => {
    loadLanding()
      .then(setData)
      .catch((e: unknown) => setError(String(e)));
  }, []);

  // solo en desarrollo: ?captura=<id de sección> deja la página en esa sección para sacar capturas
  useEffect(() => {
    if (!import.meta.env.DEV || !data) return;
    const target = new URLSearchParams(window.location.search).get("captura");
    if (!target) return;
    const timer = window.setTimeout(() => document.getElementById(target)?.scrollIntoView(), 300);
    return () => window.clearTimeout(timer);
  }, [data]);

  const depot: LatLng = useMemo(
    () => (data ? [data.network.depot.lat, data.network.depot.lon] : [0, 0]),
    [data],
  );
  const containers = useMemo(
    () => (data ? [...(data.s1.TEX?.containers ?? []), ...(data.s1.ACE?.containers ?? [])] : []),
    [data],
  );
  const plan = data?.s1[waste]?.plan ?? null;
  const legs = useMemo(() => {
    if (!plan) return [];
    const coords = new Map<string, LatLng>(containers.map((c) => [c.id, [c.lat, c.lon]]));
    return buildLegs(plan, coords, depot);
  }, [plan, containers, depot]);
  const endMinute = plan?.kpis.end_min ?? 900;
  const moment = momentAt(legs, minute, depot);
  const collected = useMemo(() => collectedBy(legs, minute), [legs, minute]);

  // el planeta: solo en la escena de la ruta, y solo se dibuja mientras se ve
  // biome-ignore lint/correctness/useExhaustiveDependencies: la escena de la ruta existe solo en su pestaña
  useEffect(() => {
    const stage = document.querySelector<HTMLElement>(".route-stage");
    const route = document.querySelector<HTMLElement>("[data-route-scene]");
    if (!data || !stage || !route) return;
    let cancelled = false;
    let scene: PlanetScene | null = null;
    const canvas = document.createElement("canvas");
    canvas.className = "planet-canvas";
    canvas.setAttribute("aria-hidden", "true");
    stage.prepend(canvas);
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) scene?.start();
      else scene?.stop();
    });
    // three.js va en su propio fragmento: el texto de la portada no espera al 3D
    import("./planet")
      .then(async ({ loadRoadsTexture, PlanetScene }) => {
        const texture = await loadRoadsTexture("./landing/jerez-calles.png");
        if (cancelled) return;
        scene = new PlanetScene(canvas, texture);
        scene.setData({
          depot,
          containers: containers.length ? containers : data.network.containers,
          plans: { TEX: data.s1.TEX?.plan ?? undefined, ACE: data.s1.ACE?.plan ?? undefined },
        });
        scene.setView({ route: -1, minute: SHIFT_START, waste: wasteRef.current });
        scene.resize();
        sceneRef.current = scene;
        observer.observe(route);
      })
      .catch(() => canvas.remove());
    const onResize = () => sceneRef.current?.resize();
    window.addEventListener("resize", onResize);
    return () => {
      cancelled = true;
      observer.disconnect();
      window.removeEventListener("resize", onResize);
      scene?.dispose();
      canvas.remove();
      sceneRef.current = null;
    };
  }, [data, containers, depot, tab]);

  const minuteFor = useCallback(
    (p: number) => SHIFT_START + clamp01((p - 0.04) / 0.88) * (Math.ceil(endMinute) + 4 - SHIFT_START),
    [endMinute],
  );
  const minuteForRef = useRef(minuteFor);
  minuteForRef.current = minuteFor;

  // scroll: la portada se aleja y, en la escena de la ruta, la página mueve el reloj de la jornada
  useEffect(() => {
    const root = rootRef.current;
    if (!data || !root) return;
    const cleanupMotion = setupMotion(root);
    const routeScene = root.querySelector("[data-route-scene]");
    routeScene?.classList.add("is-live");
    const reduced = reducedMotion();
    const ctx = gsap.context(() => {
      if (!reduced && tab === "inicio") {
        gsap.from("[data-hero-line]", {
          y: 34,
          autoAlpha: 0,
          duration: 1.1,
          ease: "power3.out",
          stagger: 0.09,
          delay: 0.15,
        });
        gsap.from(".hero-photo", { scale: 1.06, duration: 2.4, ease: "power2.out" });
        // al bajar la portada se desvanece en el sitio: la foto baja más despacio que la página y se
        // oscurece sin desaparecer (si se apaga del todo queda una franja negra vacía antes del
        // diagnóstico), y el texto sube y se va
        const leave = { trigger: ".hero", start: "top top", end: "bottom top", scrub: 0.4 };
        gsap.to(".hero-media", { yPercent: 22, autoAlpha: 0.35, ease: "none", scrollTrigger: leave });
        gsap.to(".hero-copy", {
          yPercent: -14,
          autoAlpha: 0,
          ease: "none",
          scrollTrigger: { ...leave, end: "75% top" },
        });
      }
      if (!routeScene) return;
      ScrollTrigger.create({
        trigger: "[data-route-scene]",
        start: "top bottom",
        end: "top top",
        onUpdate: (self) => sceneRef.current?.setView({ route: self.progress - 1, minute: SHIFT_START }),
      });
      ScrollTrigger.create({
        trigger: "[data-route-scene]",
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          const m = minuteForRef.current(self.progress);
          sceneRef.current?.setView({ route: self.progress, minute: m, waste: wasteRef.current });
          setMinute((prev) => (Math.abs(prev - m) >= 0.5 ? m : prev));
        },
      });
    }, root);
    return () => {
      routeScene?.classList.remove("is-live");
      ctx.revert();
      cleanupMotion();
    };
  }, [data, tab]);

  const changeWaste = (w: Waste) => {
    wasteRef.current = w;
    setWaste(w);
    sceneRef.current?.setView({ waste: w });
  };
  const changeMinute = (m: number) => {
    setMinute(m);
    sceneRef.current?.setView({ route: 0.5, minute: m, waste: wasteRef.current });
  };

  return (
    <div className="landing" ref={rootRef}>
      <SiteNav tab={tab} waste={waste} onWaste={changeWaste} />
      {tab === "inicio" && <Petals />}
      <main className={tab === "inicio" ? undefined : "is-page"}>
        {tab === "inicio" && <Hero facts={data?.metrics?.data?.containers} />}
        {!data && !error && (
          <p className="load-status" role="status">
            Cargando los datos del lunes 23…
          </p>
        )}
        {error && (
          <p className="load-error" role="alert">
            No se pudieron cargar los resultados: {error}. Ejecuta `make all` y recarga.
          </p>
        )}
        {data && (
          <>
            {tab === "problema" && (
              <>
                <NetworkIntro network={data.network} waste={waste} />
                <Diagnosis metrics={data.metrics} />
                <Why metrics={data.metrics} network={data.network} waste={waste} />
              </>
            )}
            {tab === "escenario-1" && (
              <>
                <SensorIntro network={data.network} s1={data.s1} metrics={data.metrics} waste={waste} />
                <Rule s1={data.s1} metrics={data.metrics} waste={waste} />
                <Constraints s1={data.s1} metrics={data.metrics} waste={waste} />
                <RouteScene
                  plan={plan}
                  waste={waste}
                  minute={minute}
                  onMinute={changeMinute}
                  leg={moment.leg}
                  collected={collected}
                  containers={containers}
                />
                <Shift plan={plan} waste={waste} />
              </>
            )}
            {tab === "escenario-2" && (
              <Estimation metrics={data.metrics} waste={waste} network={data.network} s2={data.s2} />
            )}
            {tab === "comparar" && (
              <Compare
                metrics={data.metrics}
                s1={data.s1}
                s2={data.s2}
                waste={waste}
                network={data.network}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
