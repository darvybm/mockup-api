/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import svgr from "vite-plugin-svgr";

// Paths answered by the Spring Boot server. In production the Cloudflare Worker routes them;
// in development the Vite server forwards them, so the browser always sees a single origin.
const SERVER_PATHS = ["/api", "/m", "/v3/api-docs", "/swagger-ui"];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const serverUrl = env.API_PROXY_TARGET ?? "http://localhost:8080";

  return {
    plugins: [react(), tailwindcss(), svgr()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: Object.fromEntries(SERVER_PATHS.map((path) => [path, { target: serverUrl }])),
    },
    test: {
      environment: "jsdom",
      setupFiles: ["./src/test/setup.ts"],
      css: true,
      restoreMocks: true,
    },
  };
});
