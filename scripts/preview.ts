import { defineConfig } from "vite";
// Serve only actual Pages files. No route fallback or application server.
export default defineConfig({
  appType: "mpa",
  build: { outDir: "dist/pages" },
  preview: { host: "127.0.0.1", port: 4174, strictPort: true },
});
