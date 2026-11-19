import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "oui-oui-baguette": fileURLToPath(
        new URL("./packages/oui-oui-baguette/src/index.tsx", import.meta.url)
      ),
    },
  },
});
