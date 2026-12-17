// Qahramonlar materiallari: baxmal po'stin, momiq mo'yna, teri, oltin, yaltiroq ko'zlar, lak bo'yoqli chana.
// Hammasi verteks rangidan foydalanadi, shuning uchun har bir material butun jamoa uchun bitta chizishda chiziladi.
import * as THREE from "three";
import { canvasTex } from "../core/textures.js";

// Kontur nuri (multfilmlardagidek qahramon qorong'i fondan ajralib turadi) va muhit akslarini kuchaytirish
// envK: muhit nuri kuchaytirgichi (tungi sahnada 1; koinotda studiya HDR yorqin bo'lgani uchun kamroq)
export const heroLook = { rim: { value: new THREE.Color("#9db8ff") }, rimK: { value: 0.42 }, envK: { value: 1 } };
// U: shu uniformlar to'plami (elflar o'zinikidan foydalanadi: ular faqat tungi sahnada bo'ladi)
// fill: kamera tomondan yumshoq yoritish (kichik qahramonlarning yuzi tunda ham o'qilsin)
export function look(mat, { rim = 1, pow = 2.6, envSpec = 1.6, envDiff = 1.3, wrap = 0, fill = 0 } = {}, U = heroLook) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = U.rim; sh.uniforms.uRimK = U.rimK; sh.uniforms.uEnvK = U.envK;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uRim; uniform float uRimK; uniform float uEnvK;")
      .replace("#include <lights_fragment_maps>", `#include <lights_fragment_maps>
        radiance *= ${envSpec.toFixed(2)} * uEnvK; iblIrradiance *= ${envDiff.toFixed(2)} * uEnvK;`)
      .replace("#include <opaque_fragment>", `{
        float fr = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight += uRim * uRimK * ${rim.toFixed(2)} * pow(fr, ${pow.toFixed(2)}) * (0.35 + 0.65 * diffuseColor.rgb);
        ${wrap ? `outgoingLight += diffuseColor.rgb * vec3(1.0, 0.45, 0.35) * ${wrap.toFixed(2)} * pow(fr, 1.5);` : ""}
        ${fill ? `outgoingLight += diffuseColor.rgb * vec3(1.0, 0.86, 0.72) * ${fill.toFixed(3)} * (1.0 - fr);` : ""}
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `hero-${rim}-${pow}-${envSpec}-${envDiff}-${wrap}-${fill}`;
  return mat;
}

/* ---------- teksturalar ---------- */
// Matolar atlasi: yuqori yarmi — kumush naqshli jiyak (galun), pastki yarmi — oq (oddiy matolar uchun)
export const ATLAS_PLAIN = [0.5, 0.25];
const clothAtlas = canvasTex(512, 128, (x, w) => {
  x.fillStyle = "#fff"; x.fillRect(0, 64, w, 64);
  const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, "#1b48a8"); g.addColorStop(0.5, "#123785"); g.addColorStop(1, "#0d2a6a");
  x.fillStyle = g; x.fillRect(0, 0, w, 64);
  const silver = "#e9f0ff";
  x.fillStyle = silver; x.fillRect(0, 4, w, 3); x.fillRect(0, 57, w, 3);
  for (let i = 0; i < w; i += 8) { x.beginPath(); x.arc(i + 4, 11.5, 1.6, 0, 7); x.fill(); x.beginPath(); x.arc(i + 4, 52.5, 1.6, 0, 7); x.fill(); }
  x.strokeStyle = silver; x.lineCap = "round";
  // to'lqinli novda
  x.lineWidth = 2; x.beginPath();
  for (let i = 0; i <= w; i += 2) { const y = 32 + Math.sin((i / 64) * Math.PI * 2) * 9; i ? x.lineTo(i, y) : x.moveTo(i, y); }
  x.stroke();
  for (let k = 0; k < w / 64; k++) {
    // qor parchasi rozetkasi
    const cx = k * 64 + 32, cy = 32;
    x.lineWidth = 2.2;
    for (let a = 0; a < 6; a++) {
      const an = (a * Math.PI) / 3, ex = cx + Math.cos(an) * 13, ey = cy + Math.sin(an) * 13;
      x.beginPath(); x.moveTo(cx, cy); x.lineTo(ex, ey); x.stroke();
      for (const s of [-1, 1]) { const bx = cx + Math.cos(an) * 8, by = cy + Math.sin(an) * 8; x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + Math.cos(an + s * 0.8) * 5, by + Math.sin(an + s * 0.8) * 5); x.stroke(); }
    }
    x.fillStyle = "#123785"; x.beginPath(); x.arc(cx, cy, 3.2, 0, 7); x.fill(); x.fillStyle = silver; x.beginPath(); x.arc(cx, cy, 2, 0, 7); x.fill();
    // novda barglari
    for (const s of [-1, 1]) { const lx = k * 64 + 32 + s * 21, ly = 32 - s * 6; x.save(); x.translate(lx, ly); x.rotate(s * 0.6); x.beginPath(); x.ellipse(0, 0, 5.5, 2.4, 0, 0, 7); x.fill(); x.restore(); }
  }
});
clothAtlas.wrapS = THREE.RepeatWrapping;

// Chana yon taxtasi: qizil lak ustida oltin islimiy naqsh (rasm va "yaltiroqlik" xaritasi bir xil chiziladi)
export const PANEL_BOX = { z0: -1.62, z1: 1.68, y0: 0.28, y1: 1.62 };
export function panelUV(z, y) { return [(z - PANEL_BOX.z0) / (PANEL_BOX.z1 - PANEL_BOX.z0), (y - PANEL_BOX.y0) / (PANEL_BOX.y1 - PANEL_BOX.y0)]; }
export const PANEL_PLAIN = [0.004, 0.004];
let panelOutline = null;           // chana.js beradi: [[z,y], ...]
export function setPanelOutline(pts) { panelOutline = pts; }
function drawPanel(x, w, h, orm) {
  const P = (z, y) => [((z - PANEL_BOX.z0) / (PANEL_BOX.z1 - PANEL_BOX.z0)) * w, (1 - (y - PANEL_BOX.y0) / (PANEL_BOX.y1 - PANEL_BOX.y0)) * h];
  const RED = orm ? "rgb(0,80,0)" : null, GOLD = orm ? "rgb(0,58,255)" : "#e9b955", GOLD2 = orm ? "rgb(0,70,255)" : "#c48a2c";
  if (orm) { x.fillStyle = RED; x.fillRect(0, 0, w, h); }
  else { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#c81a2c"); g.addColorStop(0.55, "#a4101f"); g.addColorStop(1, "#6e0814"); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  if (!panelOutline) return;
  const path = new Path2D(); panelOutline.forEach(([z, y], i) => { const [px, py] = P(z, y); i ? path.lineTo(px, py) : path.moveTo(px, py); }); path.closePath();
  x.save(); x.clip(path);
  x.lineJoin = "round"; x.lineCap = "round";
  x.strokeStyle = GOLD; x.lineWidth = 30; x.stroke(path);
  x.strokeStyle = orm ? RED : "#b3121f"; x.lineWidth = 19; x.stroke(path);
  x.strokeStyle = GOLD; x.lineWidth = 7; x.stroke(path);
  // islimiy: spiral jingalaklar, barglar, novdalar
  const S = w / 1024;
  const spiral = (cx, cy, r, turns, dir, lw) => {
    x.beginPath();
    const n = 60;
    for (let i = 0; i <= n; i++) { const t = i / n, a = dir * t * turns * Math.PI * 2, rr = r * (1 - t * 0.85); const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr; i ? x.lineTo(px, py) : x.moveTo(px, py); }
    x.lineWidth = lw; x.stroke();
  };
  const leaf = (lx, ly, ang, len, wid) => { x.save(); x.translate(lx, ly); x.rotate(ang); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * 0.5, -wid, len, 0); x.quadraticCurveTo(len * 0.5, wid, 0, 0); x.fill(); x.restore(); };
  x.strokeStyle = GOLD; x.fillStyle = GOLD;
  // asosiy novda: panel bo'ylab to'lqin
  const vine = [];
  for (let i = 0; i <= 80; i++) { const z = -1.15 + (i / 80) * 2.25; const yTop = 0.86; const y = 0.56 + Math.sin((i / 80) * Math.PI * 3) * 0.1 * Math.min(1, (yTop - 0.4) / 0.4); vine.push(P(z, y)); }
  x.lineWidth = 6 * S; x.beginPath(); vine.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.stroke();
  for (let k = 0; k < 6; k++) {
    const i = 7 + k * 13, [vx, vy] = vine[i], up = k % 2 ? 1 : -1;
    spiral(vx + 10 * S, vy + up * 34 * S, 30 * S, 1.3, up, 5 * S);
    leaf(vx, vy, up * -0.9 - 0.3, 52 * S, 13 * S);
    leaf(vx - 22 * S, vy + 4 * S, up * 0.8 + Math.PI, 40 * S, 10 * S);
    x.beginPath(); x.arc(vx + 34 * S, vy - up * 10 * S, 5 * S, 0, 7); x.fill();
  }
  // oldingi jingalak atrofida katta spirallar
  { const [cx, cy] = P(1.3, 1.08); spiral(cx, cy, 70 * S, 1.6, -1, 9 * S); leaf(cx - 40 * S, cy + 60 * S, 2.6, 70 * S, 18 * S); }
  { const [cx, cy] = P(-1.36, 1.2); spiral(cx, cy, 52 * S, 1.5, 1, 8 * S); leaf(cx + 30 * S, cy + 60 * S, 0.9, 60 * S, 15 * S); }
  // o'rtada medalyon: sakkiz qirrali yulduz
  { const [cx, cy] = P(0.15, 0.66); x.lineWidth = 6 * S; x.beginPath(); x.arc(cx, cy, 54 * S, 0, 7); x.stroke();
    x.beginPath(); for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, r = (i % 2 ? 22 : 44) * S; i ? x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r) : x.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); x.fill();
    if (!orm) { x.fillStyle = "#a4101f"; x.beginPath(); x.arc(cx, cy, 9 * S, 0, 7); x.fill(); x.fillStyle = GOLD; } }
  if (!orm) { x.globalAlpha = 0.35; x.strokeStyle = GOLD2; x.lineWidth = 2 * S; x.stroke(path); x.globalAlpha = 1; }
  x.restore();
}
let panelTex = null, panelOrm = null;
export function panelTextures() {
  if (!panelTex) {
    panelTex = canvasTex(1024, 512, (x, w, h) => drawPanel(x, w, h, false));
    panelOrm = canvasTex(1024, 512, (x, w, h) => drawPanel(x, w, h, true), false);
  }
  return [panelTex, panelOrm];
}

/* ---------- materiallar ---------- */
export function makeMaterials() {
  const [pt, po] = panelTextures();
  return {
    cloth: look(new THREE.MeshPhysicalMaterial({ vertexColors: true, map: clothAtlas, roughness: 0.74, sheen: 1, sheenRoughness: 0.42, sheenColor: new THREE.Color("#9fb4e6") }), { rim: 0.9 }),
    fur: look(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.88, sheen: 0.3, sheenRoughness: 0.6, sheenColor: new THREE.Color("#d9d2c8") }), { rim: 0.75, pow: 2.6, envDiff: 1.25 }),
    skin: look(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color("#ff9d8c") }), { rim: 0.6, wrap: 0.22 }),
    metal: look(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.26 }), { rim: 0.4, envSpec: 3.2, envDiff: 1.5 }),
    gloss: look(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05 }), { rim: 0.5, envSpec: 2.2 }),
    lacquer: look(new THREE.MeshPhysicalMaterial({ vertexColors: true, map: pt, roughnessMap: po, metalnessMap: po, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.08 }), { rim: 0.55, envSpec: 2.4 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
}
