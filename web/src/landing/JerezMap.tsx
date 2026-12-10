import type { CSSProperties, ReactNode } from "react";
import type { Network } from "../contracts/types";
import { toKm } from "./geo";

// Ventana del mapa en km respecto al centro de la red (geo.ts): ancho completo de la textura de calles.
const VIEW_X = 7;
const VIEW_Y = 3.8;
const WIDTH = 1400;
const HEIGHT = 760;

/** Coordenadas del SVG (0–1400 × 0–760) de un punto de Jerez. */
export const project = (lat: number, lon: number): [number, number] => {
  const [x, y] = toKm(lat, lon);
  return [(x + VIEW_X) * 100, (VIEW_Y - y) * 100];
};

/** El plano de calles de Jerez con la base de Guadalcacín; lo de encima va en `children`. */
export function JerezMap(props: { network: Network; label: string; children: ReactNode }) {
  const [bx, by] = project(props.network.depot.lat, props.network.depot.lon);
  return (
    <svg className="jerez-map" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={props.label}>
      <image
        href="./landing/jerez-calles.png"
        x="0"
        y={(VIEW_Y - 7) * 100}
        width={WIDTH}
        height={WIDTH}
        className="intro-streets"
      />
      {props.children}
      <circle className="intro-base-ring" cx={bx} cy={by} r="22" />
      <circle className="intro-base" cx={bx} cy={by} r="11" />
      <text className="intro-base-label" x={bx + 22} y={by - 20}>
        Base de Guadalcacín
      </text>
    </svg>
  );
}

/**
 * El detalle de un punto del mapa, a su lado: se coloca en la mitad contraria a la del punto (a su
 * izquierda si está a la derecha, encima si está abajo), así que nunca lo tapa, y deja pasar el ratón
 * para poder señalar los contenedores que queden debajo.
 */
export function MapCard(props: { at: [number, number]; className?: string; children: ReactNode }) {
  const [x, y] = props.at;
  const style = {
    left: `${(x / WIDTH) * 100}%`,
    top: `${(y / HEIGHT) * 100}%`,
    "--card-dx": x > WIDTH / 2 ? "calc(-100% - 26px)" : "26px",
    "--card-dy": y > HEIGHT / 2 ? "calc(-100% + 28px)" : "-28px",
  } as CSSProperties;
  return (
    <div
      className={props.className ? `intro-card ${props.className}` : "intro-card"}
      style={style}
      aria-live="polite"
    >
      {props.children}
    </div>
  );
}
