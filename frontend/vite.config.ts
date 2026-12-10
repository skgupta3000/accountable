/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const apiPort = process.env.API_PORT ?? "8000";

// Unit tests run in a fixed time zone, so local-date logic is tested for real (Concern 10).
if (process.env.VITEST) process.env.TZ = "America/New_York";

export default defineConfig({
  plugins: [react()],
  // Bundle every dependency when the dev server starts, so the first page load never has to
  // reload for a newly found one (that would show as a console error in the end-to-end tests).
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "react-router",
      "@tanstack/react-query",
      "@tanstack/react-table",
      "@dnd-kit/core",
      "@dnd-kit/sortable",
      "@dnd-kit/utilities",
      "recharts",
      "react-hook-form",
      "zod",
      "@hookform/resolvers/zod",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "date-fns",
      "lucide-react",
    ],
  },
  server: {
    port: Number(process.env.WEB_PORT ?? 5173),
    strictPort: true,
    proxy: {
      "/api": { target: `http://127.0.0.1:${apiPort}`, changeOrigin: true },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    // Measured when run with --coverage, as npm test does.
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/test/**"],
      reporter: [["text", { skipFull: true }]],
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 },
    },
  },
});
