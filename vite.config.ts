import tailwind from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
export default defineConfig({
  base: "/python-maintenance/",
  plugins: [tailwind(), tanstackStart({ spa: { enabled: true } }), react()],
});
