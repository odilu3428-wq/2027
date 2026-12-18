// Yangi yilgacha teskari sanoq. Vaqt O'zbekiston (Toshkent, UTC+5) bo'yicha: telefon qaysi mintaqada bo'lmasin,
// tabrik hamma joyda bir paytda ochiladi. Sinab ko'rish uchun manzil oxiriga ?ochish qo'shiladi.
export const OPEN_AT = Date.UTC(2026, 11, 31, 19, 0, 0);   // 2027-yil 1-yanvar, 00:00 Toshkent vaqti (Yangi yil kirgan payt)

export function isLocked(now = Date.now()) {
  if (/[?&]ochish\b/.test(location.search)) return false;
  return now < OPEN_AT;
}

import { startSnow } from "./snow.js";
import { createSnowSound } from "./snowSound.js";

const pad = (n) => String(n).padStart(2, "0");

// Sanoq ekranini ko'rsatadi; vaqt tugaganda onOpen() chaqiriladi
export function showCountdown(onOpen) {
  document.documentElement.classList.add("locked");
  const el = document.createElement("div");
  el.id = "countdown";
  el.innerHTML = `
    <p class="cd-top">Yangi yil tabrigi ochilishiga</p>
    <div class="cd-grid">
      <div><b data-k="d">00</b><span>kun</span></div>
      <div><b data-k="h">00</b><span>soat</span></div>
      <div><b data-k="m">00</b><span>daqiqa</span></div>
      <div><b data-k="s">00</b><span>soniya</span></div>
    </div>
    <p class="cd-year">2027</p>
    <p class="cd-note">✨ Bu sehrli tabrik <b>Yangi yil kuni</b>, 1-yanvar soat 00:00 da (Toshkent vaqti) ochiladi.<br>Ungacha kuting! Sahifani yopmasangiz, vaqt kelganda o'zi ochiladi 🎄</p>
    <p class="cd-now">Hozir Toshkentda: <span data-k="now">--:--</span></p>`;
  document.body.appendChild(el);
  let stopSnow = () => {};
  let sound = null;
  try { sound = createSnowSound(); } catch (e) { console.warn("qor ovozi:", e); }
  try { stopSnow = startSnow(el, sound); } catch (e) { console.warn("qor:", e); }

  // qor ovozi: brauzer ovozni faqat teginishdan keyin beradi
  if (sound) {
    const btn = document.createElement("button");
    btn.className = "cd-sound";
    btn.type = "button";
    const hint = document.createElement("p");
    hint.className = "cd-hint";
    hint.textContent = "🔊 Qor yog'ishini eshitish uchun ekranga teging";
    const paint = () => {
      btn.textContent = sound.enabled ? "🔊" : "🔇";
      btn.setAttribute("aria-label", sound.enabled ? "Qor ovozini o'chirish" : "Qor ovozini yoqish");
      hint.hidden = sound.started || !sound.enabled;
    };
    btn.addEventListener("click", (e) => { e.stopPropagation(); if (!sound.started && sound.enabled) sound.start(); else sound.toggle(); paint(); });
    const first = (e) => { if (e.target === btn) return; sound.start(); paint(); };
    el.addEventListener("pointerdown", first);
    el.addEventListener("touchend", first);
    el.append(btn, hint);
    paint();
  }
  const f = {}; el.querySelectorAll("[data-k]").forEach((n) => (f[n.dataset.k] = n));
  let timer = 0;
  const tick = () => {
    const now = Date.now(), left = OPEN_AT - now;
    const tz = new Date(now + 5 * 3600e3);                       // Toshkent vaqti (UTC+5, yozgi vaqt yo'q)
    f.now.textContent = `${pad(tz.getUTCHours())}:${pad(tz.getUTCMinutes())}:${pad(tz.getUTCSeconds())}`;
    if (left <= 0) {
      clearInterval(timer);
      document.documentElement.classList.remove("locked");
      el.classList.add("cd-open");
      if (sound) sound.stop();
      setTimeout(() => stopSnow(), 1150);
      setTimeout(() => el.remove(), 1200);
      onOpen();
      return;
    }
    const s = Math.floor(left / 1000);
    f.d.textContent = pad(Math.floor(s / 86400));
    f.h.textContent = pad(Math.floor((s % 86400) / 3600));
    f.m.textContent = pad(Math.floor((s % 3600) / 60));
    f.s.textContent = pad(s % 60);
  };
  tick();
  timer = setInterval(tick, 250);
}
