// The web interface (web/), built into dist/web and served by the Worker as static assets.
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// `npm run dev:web` serves the interface with hot reload and sends everything
// else to the Worker started by `npm run dev` (port 8787).
const WORKER = "http://localhost:8787";
const toWorker = {
  target: WORKER,
  changeOrigin: true,
};

export default defineConfig({
  root: "web",
  plugins: [react()],
  build: {
    outDir: "../dist/web",
    emptyOutDir: true,
    assetsInlineLimit: 0, // every asset is a file: the CSP allows no inline data except images
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": toWorker,
      "/login": toWorker,
      "/callback": toWorker,
      "/mcp": toWorker,
      "/authorize": toWorker,
      "/oauth": toWorker,
      "/.well-known": toWorker,
    },
  },
});
