import { defineConfig } from "vite";

// Served from a domain root: "/" keeps assets working on nested 404 addresses too.
export default defineConfig({
  base: "/",
  appType: "mpa",
  build: { rollupOptions: { input: ["index.html", "privacy.html", "impressum.html", "404.html"] } },
});
