import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "./",
  // Vite's cache stays out of Google Drive, which locks files it is syncing.
  cacheDir: "C:/dev/ai_writer_build/vite-cache",
  resolve: { dedupe: ["react", "react-dom", "@docx-editor.dev/core"], preserveSymlinks: true },
  build: { target: "chrome140", chunkSizeWarningLimit: 8000, assetsInlineLimit: 0 },
  worker: { format: "es" },
});
