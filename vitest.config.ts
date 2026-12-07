import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./frontend/src")
    }
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./frontend/src/tests/setup.ts"],
    include: ["frontend/src/tests/**/*.test.ts", "frontend/src/tests/**/*.test.tsx"],
    exclude: ["tests/e2e/**", "node_modules/**"]
  }
});
