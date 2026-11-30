import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Fully static, client-only build. Web Workers bundled as ES modules.
export default defineConfig({
  plugins: [react()],
  worker: {
    format: "es",
  },
  build: {
    target: "es2020",
    chunkSizeWarningLimit: 2000,
  },
});
