import { defineConfig } from "electron-vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  main: { build: { rollupOptions: { external: ["better-sqlite3", "@siwc/local", "openai"] } } },
  preload: { build: { rollupOptions: { output: { format: "cjs", entryFileNames: "index.cjs", inlineDynamicImports: true } } } },
  renderer: { plugins: [react()] }
});
