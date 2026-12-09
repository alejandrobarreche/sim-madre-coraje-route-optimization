import type { Waste } from "../../contracts/types";
import { fmtInt, fmtNumber, fmtPct } from "../../lib/format";
import type { LandingMetrics } from "../data";
import { SectionHead } from "../ui";

const WASTES = ["TEX", "ACE"] as const;
const NAME: Record<Waste, string> = { TEX: "Ropa", ACE: "Aceite" };

type Item = { name: string; note: string; text: string };

export function Estimation({ metrics }: { metrics: LandingMetrics | null }) {
  const history = metrics?.data?.history;
  const validation = metrics?.validation_s2?.by_waste;
  const traps: Item[] = [
    {
      name: "Desbordados",
      note: history ? `${fmtPct(history.overflow_rate, 1)} de las visitas` : "dato censurado",
      text: "Si el contenedor estaba desbordado, los kg anotados son su capacidad y no lo depositado. Se tratan como censurados por la derecha.",
    },
    {
      name: "Pesos que faltan",
      note: history ? `${fmtPct(history.missing_weight_rate, 1)} de las visitas` : "sin báscula",
      text: "La báscula no registró el peso. El estado observado (casi vacío, medio, lleno) acota cuánto había.",
    },
    {
      name: "Festivos y rutas canceladas",
      note: "intervalos irregulares",
      text: "No todos los intervalos duran 14 o 28 días: el ritmo se mide por día transcurrido, no por visita.",
    },
    {
      name: "Contenedores nuevos",
      note: "3 de ropa en 2026",
      text: "Con tan poca historia, su ritmo tiene que apoyarse en el de contenedores parecidos hasta que acumulen visitas propias.",
    },
  ];
  const drivers: Item[] = [
    {
      name: "Cambio de armario",
      note: "ropa",
      text: "La ropa sube en primavera y otoño y cae en agosto.",
    },
    {
      name: "Vacaciones escolares",
      note: "colegios",
      text: "Los contenedores junto a colegios casi se paran cuando no hay clase.",
    },
    {
      name: "Navidad, Semana Santa y Feria",
      note: "aceite",
      text: "El aceite sube después de Navidad, en Semana Santa y en la Feria del Caballo, sobre todo en zonas de bares.",
    },
    {
      name: "Fines de semana y tendencia",
      note: "las dos",
      text: "Se deposita más los fines de semana y el volumen crece de un año a otro.",
    },
  ];

  return (
    <section
      className="estimation tone-night sheet"
      id="sin-sensores"
      aria-labelledby="estimation-title"
      data-reveal-group
    >
      <SectionHead
        id="estimation-title"
        eyebrow="Escenario 2 · sin sensores"
        title="El llenado se estima con el histórico de recogidas"
        lead={`Sin lecturas, cuánto lleva cada contenedor se estima con las ${history ? fmtInt(history.visits) : "3.689"} visitas del histórico. Los datos tienen trampas y el llenado tiene ritmos que hay que descubrir.`}
      />

      <div className="menu">
        <div className="menu-category" data-reveal>
          <h3>Trampas del histórico</h3>
        </div>
        <ul className="menu-items">
          {traps.map((item) => (
            <li key={item.name} data-reveal>
              <span className="menu-dot menu-dot-trap" aria-hidden />
              <div>
                <p className="menu-name">
                  <strong>{item.name}</strong>
                  <span className="menu-note">{item.note}</span>
                </p>
                <p className="menu-text">{item.text}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="menu-category" data-reveal>
          <h3>Lo que mueve el llenado</h3>
        </div>
        <div className="menu-split">
          <ul className="menu-items menu-items-single">
            {drivers.map((item) => (
              <li key={item.name} data-reveal>
                <span className="menu-dot menu-dot-driver" aria-hidden />
                <div>
                  <p className="menu-name">
                    <strong>{item.name}</strong>
                    <span className="menu-note">{item.note}</span>
                  </p>
                  <p className="menu-text">{item.text}</p>
                </div>
              </li>
            ))}
          </ul>
          <figure className="disc-photo" data-reveal>
            <img
              src="./landing/feria-del-caballo-2025-img-20250519-161734.jpg"
              alt="Coches de caballos ante la caseta municipal en la Feria del Caballo de Jerez"
              width="1920"
              height="1440"
            />
            <figcaption>Feria del Caballo, Jerez, mayo de 2025.</figcaption>
          </figure>
        </div>
      </div>

      <div className="validation" data-reveal>
        <p className="validation-title">
          <strong>Validación</strong> · entrenado hasta el 31 de agosto de 2026 y probado con las recogidas de
          septiembre a noviembre
        </p>
        {validation ? (
          <dl>
            <div>
              <dt>Error medio por visita</dt>
              {WASTES.map((w) => (
                <dd key={w}>
                  <span className="validation-waste">{NAME[w]}</span> {fmtNumber(validation[w].mae_kg)} kg
                </dd>
              ))}
            </div>
            <div>
              <dt>Desbordes anticipados</dt>
              {WASTES.map((w) => (
                <dd key={w}>
                  <span className="validation-waste">{NAME[w]}</span> {validation[w].confusion.anticipated} de{" "}
                  {validation[w].overflows}
                </dd>
              ))}
            </div>
            <div>
              <dt>Falsas alarmas</dt>
              {WASTES.map((w) => (
                <dd key={w}>
                  <span className="validation-waste">{NAME[w]}</span> {validation[w].confusion.false_alarms}
                </dd>
              ))}
            </div>
          </dl>
        ) : (
          <p className="validation-pending">La validación aún no está calculada: ejecuta `make all`.</p>
        )}
      </div>
    </section>
  );
}
