/** Proyección local de Jerez compartida por la textura de calles (scripts/jerez_calles.py) y el planeta. */
export const MAP_CENTER = { lat: 36.6919, lon: -6.116105 };
export const MAP_HALF_KM = 7;

const KX = 111.32 * Math.cos((MAP_CENTER.lat * Math.PI) / 180);
const KY = 110.57;

/** Kilómetros al este y al norte del centro de la red. */
export function toKm(lat: number, lon: number): [number, number] {
  return [(lon - MAP_CENTER.lon) * KX, (lat - MAP_CENTER.lat) * KY];
}
