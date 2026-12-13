import { defineConfig } from "vite";
// Relative base so the build works on Vercel, Netlify and GitHub Pages sub-paths alike.
export default defineConfig({ base: "./", build: { target: "es2022", assetsInlineLimit: 0 } });
