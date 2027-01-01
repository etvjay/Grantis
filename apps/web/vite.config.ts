import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { docsPlugin } from "./docsPlugin";

export default defineConfig({
  plugins: [react(), docsPlugin()],
  server: {
    port: 5173,
    proxy: {
      "/v1": "http://localhost:4000",
      "/health": "http://localhost:4000",
    },
  },
});
