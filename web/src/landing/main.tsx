import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/mona-sans/wdth.css";
import "@fontsource-variable/bodoni-moda/opsz.css";
import "katex/dist/katex.min.css";
import "./landing.css";
import { Landing } from "./Landing";
import { activePalette, applyPalette } from "./palettes";

applyPalette(activePalette());

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Landing />
    </StrictMode>,
  );
}
