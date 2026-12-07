import { useEffect, useRef, useState } from "react";
import { Shell } from "./components/Shell";
import type { Network, ScenarioResult } from "./contracts/types";
import { loadMetrics, loadNetwork, loadScenario, type Metrics, type Source } from "./lib/data";
import { useRoute } from "./lib/route";
import { CompareView } from "./views/CompareView";
import { DriverView } from "./views/DriverView";
import { PlanView } from "./views/PlanView";

const PLANNING_DATE = "2026-11-23";

export function App() {
  const [route, navigate] = useRoute();
  const [network, setNetwork] = useState<Network | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, ScenarioResult | null>>({});
  const requested = useRef(new Set<string>());

  useEffect(() => {
    loadNetwork()
      .then(({ data, source }) => {
        setNetwork(data);
        setSource(source);
      })
      .catch((e: unknown) => setError(String(e)));
    loadMetrics().then(setMetrics);
  }, []);

  useEffect(() => {
    for (const scenario of ["S1", "S2"] as const) {
      const key = `${scenario}_${route.waste}`;
      if (requested.current.has(key)) continue;
      requested.current.add(key);
      loadScenario(scenario, route.waste).then((r) => setResults((prev) => ({ ...prev, [key]: r })));
    }
  }, [route.waste]);

  const result = results[`${route.scenario}_${route.waste}`] ?? null;
  const date = result?.plan?.date ?? PLANNING_DATE;

  useEffect(() => {
    const names = { plan: "Plan del día", conductor: "Hoja del conductor", comparar: "Comparar escenarios" };
    document.title = `${names[route.view]} · Vuelta`;
  }, [route.view]);

  return (
    <Shell route={route} source={source} date={date}>
      {error && (
        <p className="notice error" role="alert">
          No se pudo cargar la red: {error}. Ejecuta `make all` y vuelve a abrir la app.
        </p>
      )}
      {!network && !error && <p className="empty">Cargando la red de contenedores…</p>}
      {network && route.view === "plan" && (
        <PlanView route={route} navigate={navigate} network={network} result={result} date={date} />
      )}
      {network && route.view === "conductor" && (
        <DriverView route={route} navigate={navigate} result={result} date={date} />
      )}
      {network && route.view === "comparar" && (
        <CompareView
          route={route}
          navigate={navigate}
          metrics={metrics}
          s1={results[`S1_${route.waste}`] ?? null}
          s2={results[`S2_${route.waste}`] ?? null}
          date={date}
        />
      )}
    </Shell>
  );
}
