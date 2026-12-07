import { activePalette } from "./palettes";

/** Colores del planeta (three.js) según la paleta activa; los de la página van en variables CSS. */
const p = activePalette();

export const palette = {
  ground: p.page.ground,
  ink: p.planet.high,
  muted: p.page.muted,
  accent: p.page.accent,
  ice: p.page.ice,
  sodium: p.page.sodium,
  trip1: p.page.ice,
  trip2: p.page.sodium,
  planet: p.planet.planet,
  street: p.planet.street,
  rim: p.planet.rim,
  empty: p.planet.empty,
  fill25: p.planet.fill25,
  fill50: p.planet.fill50,
} as const;
