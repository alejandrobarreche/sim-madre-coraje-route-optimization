import { cpSync, existsSync, readFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

const RESULTS = resolve(__dirname, "../results");
const CONTENT_TYPES: Record<string, string> = {
  ".json": "application/json",
  ".pdf": "application/pdf",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

function results(): Plugin {
  return {
    name: "serve-results",
    configureServer(server) {
      server.middlewares.use("/data", (req, res, next) => {
        const file = join(RESULTS, decodeURIComponent(req.url ?? "").split("?")[0] ?? "");
        if (!file.startsWith(RESULTS) || !existsSync(file)) return next();
        res.setHeader("Content-Type", CONTENT_TYPES[extname(file)] ?? "application/octet-stream");
        res.end(readFileSync(file));
      });
    },
    closeBundle() {
      if (existsSync(RESULTS)) cpSync(RESULTS, resolve(__dirname, "dist/data"), { recursive: true });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), results()],
  // dos páginas: la portada del trabajo (index.html) y la app de planificación (app.html)
  build: {
    rollupOptions: {
      input: { index: resolve(__dirname, "index.html"), app: resolve(__dirname, "app.html") },
    },
  },
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
  test: { environment: "jsdom" },
});
