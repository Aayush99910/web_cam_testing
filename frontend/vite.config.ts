import { defineConfig } from "vite";
import { resolve } from "node:path";

const BACKEND = process.env.BACKEND_ORIGIN ?? "http://localhost:8000";

export default defineConfig({
  server: {
    port: 5173,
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
