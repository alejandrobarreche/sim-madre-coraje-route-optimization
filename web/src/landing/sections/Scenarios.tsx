import { SectionHead } from "../ui";

/** Los dos escenarios en una pantalla: qué dato tiene cada uno, qué decide y dónde se cuenta. */
export function Scenarios() {
  return (
    <section className="scenarios" id="escenarios" aria-labelledby="scenarios-title">
      <SectionHead
        id="scenarios-title"
        eyebrow="Dos escenarios"
        title="Mismo lunes, mismas reglas, distinto dato de partida"
        lead="Los dos resuelven el lunes 23 de noviembre de 2026 con el mismo camión de ropa y la misma furgoneta de aceite. Solo cambia cómo sabemos cuánto lleva cada contenedor."
      />
      <div className="scenario-cards" data-reveal-group>
        <article className="scenario-card" data-reveal>
          <p className="eyebrow">Escenario 1 · con sensores</p>
          <h3 className="heading-small">Medimos el llenado</h3>
          <p>
            Cada mañana a las 06:00 un sensor da el nivel de los 90 contenedores. Con esa lectura y el ritmo
            de llenado de los días anteriores se decide qué contenedores se vacían hoy y en qué orden.
          </p>
          <a className="button" href="#/escenario-1">
            Ver el escenario 1
          </a>
        </article>
        <article className="scenario-card" data-reveal>
          <p className="eyebrow">Escenario 2 · sin sensores</p>
          <h3 className="heading-small">Estimamos el llenado</h3>
          <p>
            Solo hay el histórico de recogidas. Un modelo estima cuánto lleva cada contenedor y con qué
            probabilidad se desbordará, y se fija el riesgo máximo que se acepta para decidir la ruta.
          </p>
          <a className="button button-secondary" href="#/escenario-2">
            Ver el escenario 2
          </a>
        </article>
      </div>
    </section>
  );
}
