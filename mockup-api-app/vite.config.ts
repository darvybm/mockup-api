/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { msw } from "msw/vite";
import icons from "unplugin-icons/vite";
import { defineConfig, loadEnv } from "vite";
import svgr from "vite-plugin-svgr";

// Paths answered by the Spring Boot server. In production the Cloudflare Worker routes them;
// in development the Vite server forwards them, so the browser always sees a single origin.
const SERVER_PATHS = ["/api", "/m", "/v3/api-docs", "/swagger-ui"];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const serverUrl = env.API_PROXY_TARGET ?? "http://localhost:8080";

  return {
    plugins: [
      react(),
      tailwindcss(),
      svgr(),
      // Icons are compiled into React components at build time; only the ones used ship.
      icons({ compiler: "jsx", jsx: "react" }),
      // Serves the Mock Service Worker script in development only (see src/mocks).
      { ...msw({ mode: "worker-only" }), apply: "serve" },
    ],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    build: {
      rolldownOptions: {
        output: {
          // Libraries change far less often than the app, so they get their own long-lived chunks
          // that browsers keep cached across releases.
          codeSplitting: {
            groups: [
              { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
              { name: "router", test: /node_modules[\\/]react-router/ },
              { name: "query", test: /node_modules[\\/]@tanstack[\\/]/ },
              { name: "i18n", test: /node_modules[\\/](i18next|react-i18next)/ },
              { name: "radix", test: /node_modules[\\/](@radix-ui|radix-ui|@floating-ui)/ },
            ],
          },
        },
      },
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
