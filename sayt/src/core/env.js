// Umumiy muhit: qurilma turi, yuklanayotgan fayllar ro'yxati
export const $ = (id) => document.getElementById(id);
export const ASSET_LOADS = [];
export const isMobile = matchMedia("(max-width: 820px)").matches || /Android|iPhone|iPad/i.test(navigator.userAgent)
  || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));   // iPadOS o'zini Mac deb ko'rsatadi
export const quality = isMobile ? 0.7 : 1;
// 3D ishlamasa: qor yog'ayotgan oddiy tabrik ko'rinadi, qora ekran emas.
// "no3d" — brauzer 3D'ni umuman qo'llamaydi; "gl-lost" — GPU vaqtincha yo'qoldi (skroll joyi saqlanadi)
export function showFallback(on = true, kind = "no3d") {
  document.body.classList.toggle(kind, on);
  if (on && kind === "no3d") document.documentElement.classList.remove("wait");
}
