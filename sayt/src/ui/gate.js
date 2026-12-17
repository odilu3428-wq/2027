// Kirish: hamma narsa yuklanguncha «Iltimos, biroz kuting» turadi.
// Brauzer musiqani o'zi qo'yishga ruxsat bersa, sahna darhol ochiladi; ruxsat bermasa (telefonlarda ko'pincha shunday),
// «Boshlash uchun ekranga teging» chiqadi: o'sha bitta teginish musiqani ham yoqadi.
export function openGate(isSoundOn) {
  const html = document.documentElement, loader = document.getElementById("loader");
  let done = false;
  const start = () => {
    if (done) return; done = true;
    html.classList.remove("wait");
    document.body.classList.add("started");
    scrollTo(0, 0);
  };
  if (!loader || isSoundOn()) return start();
  // musiqa bir lahzada boshlanishi mumkin: biroz kutib ko'ramiz
  let waited = 0;
  const poll = setInterval(() => {
    waited += 200;
    if (isSoundOn()) { clearInterval(poll); start(); }
    else if (waited >= 800 && !loader.classList.contains("tap")) {
      loader.classList.add("tap");
      const title = loader.querySelector(".ld-title"), sub = loader.querySelector(".ld-sub");
      if (title) title.innerHTML = "Hammasi tayyor! ✨";
      if (sub) sub.textContent = "Boshlash uchun ekranga teging 🎵 Ovozni balandroq qiling 🔊";
      const go = () => { clearInterval(poll); start(); };
      loader.addEventListener("click", go, { once: true });
      loader.addEventListener("touchend", go, { once: true, passive: true });
    }
  }, 200);
}
