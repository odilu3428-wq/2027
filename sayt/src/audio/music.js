// Musiqa: avtomatik boshlanadi (brauzer ruxsat bersa), aks holda ekranga birinchi teginish/bosishda. O'chirib bo'lmaydi.
// Ovoz effektlari: salyut, qo'ng'iroqlar, shamol, sanoq.
// Eslatma: brauzerlar ovozli musiqani faqat foydalanuvchi sahifaga tekkandan keyin qo'yadi; oddiy surish (skroll) buni bermaydi.
import { $ } from "../core/env.js";

export const song = $("song");
export let ac = null, soundOn = false, noiseBuf = null;
export const isSoundOn = () => soundOn;
export function startSong() { song.muted = false; const p = song.play(); if (p && p.catch) p.catch(() => {}); }
song.addEventListener("pause", () => { if (soundOn && !document.hidden) setTimeout(startSong, 150); });
document.addEventListener("visibilitychange", () => {
  if (!soundOn || document.hidden) return;
  if (song.paused) startSong();
  if (ac && ac.state === "suspended") ac.resume().catch(() => {});
});
function ensureAudioContext(force) {
  // brauzer hali ruxsat bermagan bo'lsa yaratmaymiz (aks holda konsolda ogohlantirish chiqadi), keyingi teginishda yaratiladi
  const ua = navigator.userActivation;
  if (!ac && !force && ua && !ua.isActive) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === "suspended") ac.resume().catch(() => {});
  } catch (e) { ac = null; }
}
export function enterSound() {
  if (soundOn) return; soundOn = true;
  ensureAudioContext(true);
  startSong(); gestures.forEach((ev) => removeEventListener(ev, onGesture, true));
}
// faqat brauzer "foydalanuvchi harakati" deb hisoblaydigan hodisalar
export const gestures = ["pointerdown", "pointerup", "mousedown", "touchend", "click", "keydown"];
export function onGesture() {
  // qo'shiq yuklanmasa ham (internet sekin) ovoz effektlari ishlasin
  ensureAudioContext();
  song.muted = false;
  const p = song.play();
  if (p && p.then) p.then(enterSound).catch(() => {});
}
gestures.forEach((ev) => addEventListener(ev, onGesture, { capture: true, passive: true }));
{ const p = song.play(); if (p && p.then) p.then(enterSound).catch(() => {}); }

const live = () => ac && ac.state === "running";
export function tone(f, s, d, v) { const o = ac.createOscillator(), g = ac.createGain(); o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(0.0001, s + d); o.connect(g).connect(ac.destination); o.start(s); o.stop(s + d); }
export function sfxBoom(big) {
  if (!live()) return;
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = ac.currentTime + 0.2, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = "lowpass"; f.frequency.value = big ? 420 : 650;
  g.gain.setValueAtTime(big ? 0.22 : 0.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + (big ? 1.3 : 0.7));
  s.connect(f).connect(g).connect(ac.destination); s.start(t); s.stop(t + 1.4);
}
export function sfxBells() {
  if (!live()) return;
  const t0 = ac.currentTime;
  for (let i = 0; i < 18; i++) { const f = [2093, 2349, 2637, 3136][i % 4] * (1 + (Math.random() - 0.5) * 0.02), s = t0 + i * 0.09 + Math.random() * 0.03;
    tone(f, s, 0.5, 0.03); tone(f * 2.76, s, 0.25, 0.012); }
}
export function sfxWhoosh() {
  if (!live()) return;
  if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = "bandpass"; f.Q.value = 1.5; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2400, t + 2.5);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 3);
  s.connect(f).connect(g).connect(ac.destination); s.start(t); s.stop(t + 3.1);
}
export function sfxChime() { if (!live()) return; const t = ac.currentTime; [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, t + i * 0.09, 1.2, 0.04)); }
export function sfxTick() { if (!live()) return; tone(880, ac.currentTime, 0.4, 0.07); }
