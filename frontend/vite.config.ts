import { defineConfig } from "vite";
import { resolve } from "node:path";

// Ports stay off the machine's reserved list (5173, 8000, 6300, 7474, 27017, …).
const PORT = Number(process.env.FRONTEND_PORT ?? 6400);
const BACKEND = process.env.BACKEND_ORIGIN ?? "http://localhost:8200";

export default defineConfig({
  server: {
    port: PORT,
    strictPort: true,                // fail loudly instead of drifting onto a reserved port
    host: true,                      // listen on 0.0.0.0 for LAN access
    allowedHosts: [".trycloudflare.com"],
    proxy: {
      // Both go through Vite so a single tunnel covers the whole app.
      "/api": { target: BACKEND, changeOrigin: true },
      "/ws": { target: BACKEND, ws: true, changeOrigin: true },
    },
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        view: resolve(__dirname, "view.html"),
      },
    },
  },
});
