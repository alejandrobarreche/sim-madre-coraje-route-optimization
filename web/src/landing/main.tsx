import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/jost/wght.css";
import "@fontsource-variable/source-serif-4/opsz.css";
import "katex/dist/katex.min.css";
import "../styles/tokens.css";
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
