import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [tailwindcss(), react()],
  // Inlined files would need a looser content security policy.
  build: { assetsInlineLimit: 0 },
  // The session cookie needs the site and the API on one origin.
  server: { proxy: { "/api": "http://localhost:5000" } },
});
