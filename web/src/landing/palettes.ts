/**
 * Paletas candidatas de la portada. Cada una da los colores de la página (variables CSS) y los del planeta
 * (three.js). La elegida es B; las demás se pueden ver con ?paleta=<id>.
 */
type PageColors = {
  ground: string;
  surface: string;
  surface2: string;
  surface3: string;
  ink: string;
  muted: string;
  accent: string;
  accentHover: string;
  accentInk: string;
  /** frío y cálido de los datos: viaje 1 y viaje 2, zonas del gráfico */
  ice: string;
  sodium: string;
  /** texto sobre esos dos colores */
  iceInk: string;
  sodiumInk: string;
  /** la hoja del modelo, en el tono contrario al fondo */
  paper: string;
  paperInk: string;
  paperMuted: string;
  tableLine: string;
};

type PlanetColors = {
  planet: string;
  street: string;
  rim: string;
  empty: string;
  fill25: string;
  fill50: string;
  high: string;
};

export type Palette = { id: string; name: string; idea: string; page: PageColors; planet: PlanetColors };

export const PALETTES: Palette[] = [
  {
    id: "noche",
    name: "A · Noche de Jerez",
    idea: "Las 06:00 antes de amanecer: negro de noche, blanco de cal y el coral del logo.",
    page: {
      ground: "#0a0b0d",
      surface: "#14161a",
      surface2: "#1f2228",
      surface3: "#2a2e35",
      ink: "#ecebe6",
      muted: "#a3a09a",
      accent: "#ff6f59",
      accentHover: "#ff8775",
      accentInk: "#0a0b0d",
      ice: "#8fd3ff",
      sodium: "#f5c451",
      iceInk: "#0a0b0d",
      sodiumInk: "#0a0b0d",
      paper: "#e9e8e3",
      paperInk: "#111214",
      paperMuted: "#55534e",
      tableLine: "#2a2e35",
    },
    planet: {
      planet: "#1b1e24",
      street: "#e9b98a",
      rim: "#8fd3ff",
      empty: "#3b3f47",
      fill25: "#5f646d",
      fill50: "#a7a39a",
      high: "#ecebe6",
    },
  },
  {
    id: "albero",
    name: "B · Cal y albero",
    idea: "Andalucía a pleno día: cal, el amarillo del albero, rejas negras, azulejo y teja.",
    page: {
      ground: "#f2f2f0",
      surface: "#e6e6e2",
      surface2: "#dadad5",
      surface3: "#cdccc6",
      ink: "#161412",
      muted: "#5c5850",
      accent: "#e3a21a",
      accentHover: "#efb43c",
      accentInk: "#161412",
      ice: "#3d82d6",
      sodium: "#c74a2a",
      iceInk: "#f2f2f0",
      sodiumInk: "#f2f2f0",
      paper: "#161412",
      paperInk: "#f2f2f0",
      paperMuted: "#a9a398",
      tableLine: "#cdccc6",
    },
    planet: {
      planet: "#1d1b18",
      street: "#e3a21a",
      rim: "#f2f2f0",
      empty: "#47433d",
      fill25: "#6e6960",
      fill50: "#a8a296",
      high: "#f2f2f0",
    },
  },
  {
    id: "bodega",
    name: "C · Bodega",
    idea: "Las botas de jerez pintadas de negro con tiza: madera oscura, tiza y el oro del fino.",
    page: {
      ground: "#120e0b",
      surface: "#1c1612",
      surface2: "#29201a",
      surface3: "#372b23",
      ink: "#ece8e1",
      muted: "#a99d8f",
      accent: "#e8c35a",
      accentHover: "#f0d27a",
      accentInk: "#120e0b",
      ice: "#9cc3d5",
      sodium: "#d9473b",
      iceInk: "#120e0b",
      sodiumInk: "#120e0b",
      paper: "#ece8e1",
      paperInk: "#120e0b",
      paperMuted: "#5b5047",
      tableLine: "#372b23",
    },
    planet: {
      planet: "#211a15",
      street: "#b98242",
      rim: "#9cc3d5",
      empty: "#3e332b",
      fill25: "#65584d",
      fill50: "#a5998c",
      high: "#ece8e1",
    },
  },
  {
    id: "cobalto",
    name: "D · Cobalto y señal",
    idea: "Un plano técnico: azul cobalto con calles como líneas de plano y el naranja de señalización, su complementario.",
    page: {
      ground: "#0b1e3f",
      surface: "#10284f",
      surface2: "#17325f",
      surface3: "#203d70",
      ink: "#eef2f8",
      muted: "#a8b5cc",
      accent: "#ff7a1a",
      accentHover: "#ff9142",
      accentInk: "#0b1e3f",
      ice: "#7fd1ff",
      sodium: "#ffffff",
      iceInk: "#0b1e3f",
      sodiumInk: "#0b1e3f",
      paper: "#eef2f8",
      paperInk: "#0b1e3f",
      paperMuted: "#4a5a78",
      tableLine: "#203d70",
    },
    planet: {
      planet: "#0e2551",
      street: "#9cc0ff",
      rim: "#7fd1ff",
      empty: "#2a4170",
      fill25: "#4f6796",
      fill50: "#a8b5cc",
      high: "#eef2f8",
    },
  },
  {
    id: "hormigon",
    name: "E · Hormigón y rojo señal",
    idea: "Logística y cartel de carretera: gris hormigón, negro y un solo rojo de señal de tráfico.",
    page: {
      ground: "#e4e3df",
      surface: "#d8d7d2",
      surface2: "#cbcac4",
      surface3: "#bebdb6",
      ink: "#111111",
      muted: "#53524d",
      accent: "#e63312",
      accentHover: "#f04b2b",
      accentInk: "#ffffff",
      ice: "#1f5fbf",
      sodium: "#f2b705",
      iceInk: "#ffffff",
      sodiumInk: "#111111",
      paper: "#111111",
      paperInk: "#e4e3df",
      paperMuted: "#a3a19a",
      tableLine: "#bebdb6",
    },
    planet: {
      planet: "#161616",
      street: "#d9d8d3",
      rim: "#e4e3df",
      empty: "#3a3a3a",
      fill25: "#5e5e5e",
      fill50: "#9c9c9c",
      high: "#e4e3df",
    },
  },
];

/** La elegida es B, cal y albero; las demás quedan para compararlas con ?paleta=<id> mientras se pule. */
export const DEFAULT_PALETTE = "albero";

export function activePalette(): Palette {
  const fallback = PALETTES.find((p) => p.id === DEFAULT_PALETTE) ?? (PALETTES[0] as Palette);
  if (typeof window === "undefined") return fallback;
  const id = new URLSearchParams(window.location.search).get("paleta");
  return PALETTES.find((p) => p.id === id) ?? fallback;
}

export function choosePalette(id: string) {
  const url = new URL(window.location.href);
  if (id === DEFAULT_PALETTE) url.searchParams.delete("paleta");
  else url.searchParams.set("paleta", id);
  window.location.assign(url.toString());
}

const CSS_VARS: Record<keyof PageColors, string> = {
  ground: "--ground",
  surface: "--surface",
  surface2: "--surface-2",
  surface3: "--surface-3",
  ink: "--ink",
  muted: "--muted",
  accent: "--accent",
  accentHover: "--accent-hover",
  accentInk: "--accent-ink",
  ice: "--ice",
  sodium: "--sodium",
  iceInk: "--ice-ink",
  sodiumInk: "--sodium-ink",
  paper: "--paper",
  paperInk: "--paper-ink",
  paperMuted: "--paper-muted",
  tableLine: "--table-line",
};

/** Escribe la paleta en :root antes de pintar la página. */
export function applyPalette(p: Palette) {
  const root = document.documentElement;
  for (const [key, name] of Object.entries(CSS_VARS))
    root.style.setProperty(name, p.page[key as keyof PageColors]);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", p.page.ground);
}
