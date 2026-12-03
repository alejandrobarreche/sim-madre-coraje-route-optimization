import { useEffect, useMemo, useState } from "react";
import { Kpis } from "./components/Kpis";
import { Legend } from "./components/Legend";
import { MapView } from "./components/MapView";
import { RouteSheet } from "./components/RouteSheet";
import { Segmented } from "./components/Segmented";
import type { DailyPlan, Network, Scenario, Waste } from "./contracts/types";
import { loadNetwork, loadPlan, type Source } from "./lib/data";
import { tokens } from "./styles/tokens";

export function App() {
  const [scenario, setScenario] = useState<Scenario>("S1");
  const [waste, setWaste] = useState<Waste>("TEX");
  const [network, setNetwork] = useState<Network | null>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [plan, setPlan] = useState<DailyPlan | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadNetwork()
      .then(({ data, source }) => {
        setNetwork(data);
        setSource(source);
      })
      .catch((e: unknown) => setError(String(e)));
  }, []);

  useEffect(() => {
    loadPlan(scenario, waste).then(setPlan);
  }, [scenario, waste]);

  const containers = useMemo(
    () => (network?.containers ?? []).filter((c) => c.waste === waste),
    [network, waste],
  );

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src="./logo.svg" alt="" width={32} height={32} />
          <div>
            <h1>{tokens.brand.name}</h1>
            <p>{tokens.brand.tagline}</p>
          </div>
        </div>
        <div className="controls">
          <Segmented
            label="Escenario"
            value={scenario}
            onChange={setScenario}
            options={[
              { value: "S1", label: "Con sensores" },
              { value: "S2", label: "Sin sensores" },
            ]}
          />
          <Segmented
            label="Residuo"
            value={waste}
            onChange={setWaste}
            options={[
              { value: "TEX", label: "Textil" },
              { value: "ACE", label: "Aceite" },
            ]}
          />
          {source && (
            <span className={`badge ${source}`} title="En vivo = API FastAPI; estático = results/*.json">
              {source === "live" ? "En vivo" : "Estático"}
            </span>
          )}
        </div>
      </header>
      {error && <p className="error">No se pudo cargar la red: {error}. ¿Has ejecutado `make all`?</p>}
      <main className="layout">
        <div className="map-wrap">
          {network && <MapView network={network} plan={plan} containers={containers} />}
          <Legend />
        </div>
        <aside className="panel">
          <p className="eyebrow">
            Lunes 23 nov 2026 · {waste === "TEX" ? "Camión de textil" : "Furgoneta de aceite"}
          </p>
          <Kpis plan={plan} />
          <RouteSheet plan={plan} />
        </aside>
      </main>
      <footer className="foot">{tokens.brand.case} · Datos sintéticos con fines docentes</footer>
    </div>
  );
}
