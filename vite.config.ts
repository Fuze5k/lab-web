import { defineConfig } from "vite";

// Relative base: the built site works from any path (GitHub Pages project page, Cloudflare Pages, a plain folder server).
export default defineConfig({ base: "./", build: { target: "es2022", chunkSizeWarningLimit: 900 } });
