import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export default defineConfig({
  resolve: { alias: [{ find: /^@\//, replacement: `${resolve(fileURLToPath(new URL(".", import.meta.url)))}/` }] },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    clearMocks: true,
  },
});
