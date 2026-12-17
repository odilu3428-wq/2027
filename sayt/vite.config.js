import { defineConfig } from "vite";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// public/music.mp3 qo'yilgan bo'lsa birinchi navbatda o'sha chalinadi; bo'lmasa sahifadan olib tashlanadi
// (aks holda brauzer har safar yo'q faylni so'rab, konsolda 404 xato chiqarardi)
const optionalLocalSong = {
  name: "optional-local-song",
  transformIndexHtml(html) {
    const has = existsSync(fileURLToPath(new URL("./public/music.mp3", import.meta.url)));
    return has ? html : html.replace(/\s*<source src="music\.mp3"[^>]*>/, "");
  },
};

// 3D sahna kodi (main + three) kirish fayli bilan birga darhol yuklana boshlasin: bitta kutish bosqichi kamayadi
const preloadScene = {
  name: "preload-scene",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(html, ctx) {
      if (!ctx.bundle) return html;
      const files = Object.values(ctx.bundle).filter((c) => c.type === "chunk" && (c.name === "main" || c.name === "three")).map((c) => c.fileName);
      return { html, tags: files.map((f) => ({ tag: "link", attrs: { rel: "modulepreload", crossorigin: "", href: "./" + f }, injectTo: "head" })) };
    },
  },
};

// base "./" — tayyor dist papkasi istalgan joydan (Netlify, drag-and-drop, ichki papka) ishlaydi
export default defineConfig({
  base: "./",
  plugins: [optionalLocalSong, preloadScene],
  build: {
    target: "es2020",
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three")) return "three";
        },
      },
    },
  },
  server: { host: true },
});
