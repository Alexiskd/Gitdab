import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { mistralChatPlugin } from "./server/mistral-chat";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    base: "./",
    plugins: [
      react(),
      tailwindcss(),
      mistralChatPlugin({ apiKey: env.MISTRAL_API_KEY }),
    ],
    resolve: {
      alias: {
        "oui-oui-baguette": fileURLToPath(
          new URL("./packages/oui-oui-baguette/src/index.tsx", import.meta.url)
        ),
      },
    },
  };
});
