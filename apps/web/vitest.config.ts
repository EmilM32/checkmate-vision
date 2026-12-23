import { defineConfig } from "vitest/config"

export default defineConfig({
  // tsconfig keeps JSX for Next.js, so the tests need it compiled here.
  oxc: {
    jsx: { runtime: "automatic" },
  },
  resolve: {
    alias: {
      "@": import.meta.dirname,
    },
  },
  test: {
    include: ["**/__tests__/**/*.test.{ts,tsx}"],
    environment: "happy-dom",
  },
})
