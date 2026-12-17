// Kirish nuqtasi: sahifa har doim boshidan ochiladi; brauzer 3D'ni (WebGL2) qo'llasa sahna yuklanadi,
// aks holda qora ekran o'rniga qor yog'ayotgan oddiy tabrik ko'rsatiladi.
import "./style.css";
import { showFallback } from "./core/env.js";
import { isLocked, showCountdown } from "./ui/countdown.js";

// Yangilanganda har doim boshidan (koinotdan) boshlanadi
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
scrollTo(0, 0);
// Orqaga qaytganda (bfcache) WebGL yo'qolgan bo'lishi mumkin: sahifani toza ochamiz
addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });

function hasWebGL2() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();          // sinov kontekstini darhol bo'shatamiz
    return true;
  } catch (e) { return false; }
}

function start() {
  import("./audio/music.js").catch((e) => console.error(e));   // musiqa faqat tabrik ochilganda boshlanadi
  if (hasWebGL2()) import("./main.js").catch((e) => { console.error(e); showFallback(); });
  else showFallback();
}

// Yangi yil kelmaguncha teskari sanoq ko'rsatiladi, vaqt kelganda sahna o'zi ochiladi
if (isLocked()) showCountdown(start);
else start();
