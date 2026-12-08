import type { ScenarioResult, Waste } from "../../contracts/types";
import { fmtClock, fmtEuro, fmtInt } from "../../lib/format";
import { type LandingMetrics, riskClass } from "../data";
import { Tex } from "../ui";

type Piece = {
  id: string;
  title: string;
  gist: string;
  tex?: string;
  text: string;
  today?: string;
  symbols?: { tex: string; text: string }[];
};

const S = String.raw;

/**
 * El modelo de rutas pieza a pieza: el objetivo fijo a la izquierda y cada familia de restricciones en una
 * tarjeta desplegable con su ecuación y sus valores del lunes 23 (de results/).
 */
export function Equations(props: {
  s1: Record<Waste, ScenarioResult | null>;
  metrics: LandingMetrics | null;
}) {
  const { s1, metrics } = props;
  const tex = s1.TEX?.plan?.context;
  const ace = s1.ACE?.plan?.context;
  const tau = metrics?.plan_s1?.policy_tau ?? 0.1;
  const count = (w: Waste, cls: string) =>
    (s1[w]?.containers ?? []).filter((c) => riskClass(c, tau) === cls).length;
  const unitOverflow = (w: Waste) => {
    const d = metrics?.diagnosis?.by_waste[w];
    const f = metrics?.fixed_routes?.[w];
    return d && f && d.overflow_visits ? f.overflow_cost_eur / d.overflow_visits : null;
  };
  const restricted = metrics?.data?.containers.restricted;
  const both = (a?: string, b?: string) => (a && b ? `${a} en ropa y ${b} en aceite` : (a ?? b ?? ""));

  const pieces: Piece[] = [
    {
      id: "variables",
      title: "Las variables",
      gist: "Qué decide el modelo y qué calcula a partir de ello.",
      text: "Para cada día y vehículo, el modelo decide qué arcos recorre cada viaje y qué contenedores entran en él; las horas salen de esas decisiones.",
      symbols: [
        { tex: S`x_{ijk} \in \{0,1\}`, text: "el viaje k va directo de i a j" },
        { tex: S`y_{ik} \in \{0,1\}`, text: "el contenedor i se vacía en el viaje k" },
        { tex: S`z_i \in \{0,1\}`, text: "el contenedor i se aplaza" },
        { tex: S`w_k \in \{0,1\}`, text: "el viaje k se hace" },
        { tex: S`a_i`, text: "hora de llegada al contenedor i" },
        { tex: S`S_k,\ E_k`, text: "salida del viaje k y fin de su descarga" },
      ],
    },
    {
      id: "asignacion",
      title: "Recoger o aplazar",
      gist: "Cada candidato va en un viaje o se aplaza; un obligatorio, nunca.",
      tex: S`\begin{gathered} \sum_{k \in K} y_{ik} + z_i = 1 \quad \forall i \in N \\ z_i = 0 \quad \forall i \in N_m \end{gathered}`,
      text: "Los obligatorios son los de riesgo de desborde por encima del umbral; los opcionales pueden quedarse fuera si no compensa el desvío.",
      today:
        s1.TEX && s1.ACE
          ? `${count("TEX", "mandatory")} obligatorios y ${count("TEX", "optional")} opcionales en ropa; ${count("ACE", "mandatory")} y ${count("ACE", "optional")} en aceite.`
          : undefined,
    },
    {
      id: "flujo",
      title: "Salir y volver a la base",
      gist: "Cada viaje empieza y termina en Guadalcacín.",
      tex: S`\begin{gathered} \sum_{j} x_{ijk} = \sum_{j} x_{jik} = y_{ik} \\ \sum_{j \in N} x_{0jk} = \sum_{j \in N} x_{j0k} = w_k \end{gathered}`,
      text: "Si el vehículo entra en un contenedor, sale de él; cada viaje que se hace sale una vez de la base y vuelve una vez.",
    },
    {
      id: "capacidad",
      title: "La carga de cada viaje",
      gist: "Ningún viaje supera la carga útil del vehículo.",
      tex: S`\sum_{i \in N} q_i\, y_{ik} \le Q\, w_k \quad \forall k \in K`,
      text: "q es lo que se espera sacar de cada contenedor a la hora de la ruta, topado en su capacidad. Si no cabe, el vehículo descarga y sale de nuevo.",
      today: both(
        tex ? `Q = ${fmtInt(tex.vehicle_capacity_kg)} kg` : undefined,
        ace ? `${fmtInt(ace.vehicle_capacity_kg)} kg` : undefined,
      ),
    },
    {
      id: "horas",
      title: "Las horas de llegada",
      gist: "La hora de cada parada se arrastra por la ruta.",
      tex: S`a_j \ge a_i + s + \tau_{ij} - M\,(1 - x_{ijk})`,
      text: "Llegar a j exige haber vaciado i y conducido hasta j. Estas desigualdades también impiden los subciclos, como las de Miller-Tucker-Zemlin.",
      today: both(
        tex ? `s = ${fmtInt(tex.service_min)} min de vaciado` : undefined,
        ace ? `${fmtInt(ace.service_min)} min` : undefined,
      ),
    },
    {
      id: "viajes",
      title: "Viajes encadenados",
      gist: "El siguiente viaje sale cuando acaba la descarga del anterior.",
      tex: S`\begin{gathered} S_1 = T_0, \qquad S_{k+1} \ge E_k \\ E_k \ge a_i + s + \tau_{i0} + u - M\,(1 - x_{i0k}) \end{gathered}`,
      text: "Un mismo vehículo puede hacer varios viajes al día, uno detrás de otro, con la descarga en la base entre medias.",
      today: both(
        tex ? `u = ${fmtInt(tex.unload_min)} min de descarga` : undefined,
        ace ? `${fmtInt(ace.unload_min)} min` : undefined,
      ),
    },
    {
      id: "jornada",
      title: "La jornada",
      gist: "De vuelta y descargado antes de que acabe el turno.",
      tex: S`E_k \le T_1 \quad \forall k \in K`,
      text: "El vehículo sale al empezar el turno y la última descarga tiene que haber terminado antes de que acabe (S-05).",
      today: tex ? `T_0 = ${fmtClock(tex.shift_start_min)}, T_1 = ${fmtClock(tex.shift_end_min)}` : undefined,
    },
    {
      id: "centro",
      title: "La ventana de Centro",
      gist: "En las calles peatonales solo se carga por la mañana.",
      tex: S`a_i \le T_c \quad \forall i \in N_c`,
      text: "El vaciado de un contenedor de Centro tiene que empezar antes del cierre de la carga y descarga (S-07).",
      today: tex
        ? `T_c = ${fmtClock(tex.restricted_end_min)}${restricted ? `, ${restricted} contenedores en Centro` : ""}`
        : undefined,
    },
    {
      id: "premio",
      title: "El premio de los opcionales",
      gist: "Aplazar cuesta lo que costaría su desborde esperado.",
      tex: S`\pi_i = p_i \, C_{\text{desborde}}`,
      text: "Por eso el optimizador recoge un opcional solo si desviarse hasta él cuesta menos que el riesgo que evita.",
      today: both(
        unitOverflow("TEX") !== null ? `C = ${fmtEuro(unitOverflow("TEX") ?? 0)}` : undefined,
        unitOverflow("ACE") !== null ? fmtEuro(unitOverflow("ACE") ?? 0) : undefined,
      ),
    },
  ];

  return (
    <section className="equations tone-night sheet" aria-labelledby="equations-title" data-reveal-group>
      <div className="equations-intro">
        <h2 id="equations-title" className="heading" data-reveal>
          La ruta, en ecuaciones
        </h2>
        <p className="lead" data-reveal>
          Un problema de rutas con varios viajes por vehículo, capacidad, jornada y ventana horaria. Cada
          pieza tiene su ecuación: ábrela para verla con los números del lunes 23.
        </p>
        <div className="objective" data-reveal>
          <p className="objective-label">Lo que se minimiza</p>
          <Tex block>
            {S`\begin{aligned} \min\; & \sum_{k \in K} \sum_{i,j \in V} \left(c_{km}\, d_{ij} + c_h\, \tau_{ij}\right) x_{ijk} \\ & + c_h\, s \sum_{i,k} y_{ik} + c_h\, u \sum_{k} w_k + \sum_{i \in N} \pi_i\, z_i \end{aligned}`}
          </Tex>
          <p className="objective-note">
            Los kilómetros, el tiempo del conductor al conducir, vaciar y descargar, y el premio de cada
            contenedor que se aplaza.
          </p>
        </div>
        <p className="equations-solver" data-reveal>
          Se resuelve con OR-Tools, que para en un número fijo de soluciones para dar siempre la misma ruta
          (S-04), y se contrasta con un MILP exacto en HiGHS.
        </p>
      </div>

      <div className="pieces">
        {pieces.map((piece, i) => (
          <details key={piece.id} className="piece" open={i === 0} data-reveal>
            <summary>
              <span className="piece-head">
                <span className="piece-title">{piece.title}</span>
                <span className="piece-gist">{piece.gist}</span>
              </span>
              <span className="piece-ring" aria-hidden />
            </summary>
            <div className="piece-body">
              {piece.tex && <Tex block>{piece.tex}</Tex>}
              {piece.symbols && (
                <dl className="symbols">
                  {piece.symbols.map((s) => (
                    <div key={s.tex}>
                      <dt>
                        <Tex>{s.tex}</Tex>
                      </dt>
                      <dd>{s.text}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <p>{piece.text}</p>
              {piece.today && (
                <p className="piece-today">
                  <strong>El lunes 23:</strong> {piece.today}
                </p>
              )}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
