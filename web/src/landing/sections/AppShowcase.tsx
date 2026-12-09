const VIEWS = [
  {
    tab: "Plan del día",
    who: "Para la delegada",
    image: "./landing/app-plan.jpg",
    alt: "Vista Plan del día de la app: mapa de Jerez con los contenedores por nivel, las dos rutas y los indicadores",
    href: "./app.html#/plan?s=S1&w=TEX",
    text: "El mapa con cada contenedor coloreado por su nivel, las rutas por viaje, los seis indicadores del día y la jornada del camión, que se puede reproducir minuto a minuto. Debajo, las paradas y la lista de urgencia con lo que se aplaza.",
  },
  {
    tab: "Hoja del conductor",
    who: "En el móvil, por la mañana",
    image: "./landing/app-conductor.jpg",
    alt: "Hoja del conductor en la app: paradas en orden con hora de llegada, barrio y kg esperados",
    href: "./app.html#/conductor?s=S1&w=TEX",
    text: "Las paradas en orden con la hora de llegada, el barrio y los kg esperados; avisos de Centro y de contenedor lleno, un enlace para llegar a cada parada y la hoja descargable en CSV o impresa.",
  },
  {
    tab: "Comparar escenarios",
    who: "Para el patronato",
    image: "./landing/app-comparar.jpg",
    alt: "Vista Comparar escenarios de la app: rutas fijas, con sensores y sin sensores en columnas",
    href: "./app.html#/comparar?s=S1&w=TEX",
    text: "El mismo día con sensores y sin ellos frente al día medio de las rutas fijas: contenedores, kilómetros, coste de rutas, desbordes y coste total, sumados al céntimo.",
  },
];

export function AppShowcase() {
  return (
    <section className="showcase" id="app" aria-labelledby="app-title">
      <div className="showcase-head" data-reveal-group>
        <h2 id="app-title" className="heading" data-reveal>
          La app
        </h2>
        <p className="lead" data-reveal>
          Lo que ve cada persona por la mañana, con los datos del día.
        </p>
      </div>
      <div className="folders">
        {VIEWS.map((v, i) => (
          <article key={v.tab} className={`folder folder-${i + 1}`} aria-labelledby={`folder-${i}`}>
            <div className="folder-tab">
              <h3 id={`folder-${i}`}>{v.tab}</h3>
            </div>
            <div className="folder-body">
              <img src={v.image} alt={v.alt} width="1440" height="900" />
              <div className="folder-text">
                <p className="folder-who">{v.who}</p>
                <p>{v.text}</p>
                <a className={i === 0 ? "button" : "button button-secondary"} href={v.href}>
                  Abrir {v.tab.toLowerCase()}
                </a>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
