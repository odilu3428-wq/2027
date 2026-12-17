// Protsedural "haykaltaroshlik" vositalari: Qor bobo, bug'ular va chana shular bilan yasaladi.
// Har bir bo'lak (Part) oddiy massivlardan iborat: joylashuv, normal, uv, rang, suyak indekslari va og'irliklari.
// Bir xil materialdagi bo'laklar oxirida bitta geometriyaga birlashtiriladi (kam chizish = silliq ishlash).
import * as THREE from "three";

export const UP = new THREE.Vector3(0, 1, 0);
const V3 = THREE.Vector3;
const _p = new V3(), _q = new V3(), _n = new V3(), _c = new THREE.Color();
export const TAU = Math.PI * 2;
export const sat = (x) => Math.max(0, Math.min(1, x));
export const sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;

/* ---------- shovqin: mo'yna to'dalari, rang dog'lari ---------- */
function hash3(x, y, z) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const a = hash3(ix, iy, iz), b = hash3(ix + 1, iy, iz), c = hash3(ix, iy + 1, iz), d = hash3(ix + 1, iy + 1, iz);
  const e = hash3(ix, iy, iz + 1), f = hash3(ix + 1, iy, iz + 1), g = hash3(ix, iy + 1, iz + 1), h = hash3(ix + 1, iy + 1, iz + 1);
  return mix(mix(mix(a, b, u), mix(c, d, u), v), mix(mix(e, f, u), mix(g, h, u), v), w);
}
export const fbm3 = (x, y, z) => noise3(x, y, z) * 0.55 + noise3(x * 2.1 + 7, y * 2.1, z * 2.1) * 0.3 + noise3(x * 4.3, y * 4.3 + 3, z * 4.3) * 0.15;
// takrorlanadigan tasodif (har safar bir xil model chiqishi uchun)
let seed = 7;
export const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
export const resetRand = (s = 7) => { seed = s; };

/* ---------- SDF (masofa funksiyalari): silliq, "loydan yasalgandek" shakllar ---------- */
export function sdEllipsoid(x, y, z, rx, ry, rz) {      // (Math.hypot sekin — to'g'ridan-to'g'ri ildiz)
  const ax = x / rx, ay = y / ry, az = z / rz, bx = ax / rx, by = ay / ry, bz = az / rz;
  const k0 = Math.sqrt(ax * ax + ay * ay + az * az), k1 = Math.sqrt(bx * bx + by * by + bz * bz);
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
}
export function sdCapsule(x, y, z, ax, ay, az, bx, by, bz, ra, rb = ra) {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
  const h = sat((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz));
  const qx = px - dx * h, qy = py - dy * h, qz = pz - dz * h;
  return Math.sqrt(qx * qx + qy * qy + qz * qz) - mix(ra, rb, h);
}
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);

/* ---------- bo'lak ---------- */
export class Part {
  constructor(n, idx) {
    this.n = n; this.idx = idx;
    this.pos = new Float32Array(n * 3); this.nrm = new Float32Array(n * 3); this.uv = new Float32Array(n * 2);
    this.col = new Float32Array(n * 3).fill(1); this.si = new Uint16Array(n * 4); this.sw = new Float32Array(n * 4);
    this.par = new Float32Array(n * 2);          // sirt parametrlari (u, v): rang va og'irlik funksiyalari uchun
    for (let i = 0; i < n; i++) this.sw[i * 4] = 1;
  }
  computeNormals() {
    const { pos: P, nrm: N, idx } = this; N.fill(0);
    for (let f = 0; f < idx.length; f += 3) {
      const a = idx[f] * 3, b = idx[f + 1] * 3, c = idx[f + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz;
    }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
    return this;
  }
  flipWinding() { const I = this.idx; for (let f = 0; f < I.length; f += 3) { const t = I[f + 1]; I[f + 1] = I[f + 2]; I[f + 2] = t; } return this; }
  flip() { this.flipWinding(); for (let i = 0; i < this.nrm.length; i++) this.nrm[i] = -this.nrm[i]; return this; }
  // har bir verteksga: fn(p, n, u, v, i) → THREE.Color | [r,g,b]
  paint(fn) {
    const p = new V3(), n = new V3();
    for (let i = 0; i < this.n; i++) {
      p.fromArray(this.pos, i * 3); n.fromArray(this.nrm, i * 3);
      const c = typeof fn === "function" ? fn(p, n, this.par[i * 2], this.par[i * 2 + 1], i) : fn;
      if (c.isColor) this.col.set([c.r, c.g, c.b], i * 3); else if (typeof c === "string" || typeof c === "number") { _c.set(c); this.col.set([_c.r, _c.g, _c.b], i * 3); } else this.col.set(c, i * 3);
    }
    return this;
  }
  tint(fn) {      // mavjud rangni ko'paytirish (soya, dog'lar)
    const p = new V3(), n = new V3();
    for (let i = 0; i < this.n; i++) { p.fromArray(this.pos, i * 3); n.fromArray(this.nrm, i * 3); const k = fn(p, n, this.par[i * 2], this.par[i * 2 + 1]); this.col[i * 3] *= k; this.col[i * 3 + 1] *= k; this.col[i * 3 + 2] *= k; }
    return this;
  }
  rigid(b) { for (let i = 0; i < this.n; i++) { this.si.set([b, 0, 0, 0], i * 4); this.sw.set([1, 0, 0, 0], i * 4); } return this; }
  // fn(p, u, v) → [[suyak, og'irlik], ...] (eng ko'pi 4 ta; normallashtiriladi)
  weights(fn) {
    const p = new V3();
    for (let i = 0; i < this.n; i++) {
      p.fromArray(this.pos, i * 3);
      const w = fn(p, this.par[i * 2], this.par[i * 2 + 1]).filter((x) => x[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const s = w.reduce((a, x) => a + x[1], 0) || 1;
      for (let k = 0; k < 4; k++) { this.si[i * 4 + k] = w[k] ? w[k][0] : 0; this.sw[i * 4 + k] = w[k] ? w[k][1] / s : 0; }
    }
    return this;
  }
  uvs(fn) { for (let i = 0; i < this.n; i++) { const r = fn(this.par[i * 2], this.par[i * 2 + 1], i); this.uv[i * 2] = r[0]; this.uv[i * 2 + 1] = r[1]; } return this; }
  apply(m) {
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < this.n; i++) {
      _p.fromArray(this.pos, i * 3).applyMatrix4(m).toArray(this.pos, i * 3);
      _n.fromArray(this.nrm, i * 3).applyMatrix3(nm).normalize().toArray(this.nrm, i * 3);
    }
    if (m.determinant() < 0) this.flipWinding();     // ko'zgu: normal to'g'ri, faqat uchburchak tartibi
    return this;
  }
  displace(fn) {       // normal bo'yicha surish: fn(p, n, u, v) → masofa (normallar qayta hisoblanadi)
    const p = new V3(), n = new V3();
    for (let i = 0; i < this.n; i++) {
      p.fromArray(this.pos, i * 3); n.fromArray(this.nrm, i * 3);
      p.addScaledVector(n, fn(p, n, this.par[i * 2], this.par[i * 2 + 1])).toArray(this.pos, i * 3);
    }
    return this.computeNormals().fixSeams();
  }
  warp(fn) {           // erkin deformatsiya: fn(p) p ni o'zgartiradi
    const p = new V3();
    for (let i = 0; i < this.n; i++) { p.fromArray(this.pos, i * 3); fn(p, this.par[i * 2], this.par[i * 2 + 1]); p.toArray(this.pos, i * 3); }
    return this.computeNormals().fixSeams();
  }
  fixSeams() { if (this._seam) this._seam(); return this; }
  clone() {
    const P = new Part(this.n, this.idx.slice());
    for (const k of ["pos", "nrm", "uv", "col", "si", "sw", "par"]) P[k].set(this[k]);
    P._seamFor = this._seamFor; P._seam = this._seamFor ? this._seamFor(P) : null;
    return P;
  }
  mirrorX() { return this.clone().apply(new THREE.Matrix4().makeScale(-1, 1, 1)); }
}

// Parametrik to'r: u atrofida (yopiq), v bo'ylab. fn(u, v, out) → joylashuv
export function grid(nu, nv, fn, { closedU = true, closedV = false, orient = true } = {}) {
  const cols = nu + 1, n = cols * (nv + 1), idx = new Uint32Array(nu * nv * 6);
  let k = 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
    idx[k++] = a; idx[k++] = b; idx[k++] = c; idx[k++] = b; idx[k++] = d; idx[k++] = c;
  }
  const P = new Part(n, idx);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const t = j * cols + i, u = i / nu, v = j / nv;
    fn(closedU && i === nu ? 0 : u, v, _p);
    P.pos[t * 3] = _p.x; P.pos[t * 3 + 1] = _p.y; P.pos[t * 3 + 2] = _p.z;
    P.uv[t * 2] = u; P.uv[t * 2 + 1] = v; P.par[t * 2] = u; P.par[t * 2 + 1] = v;
  }
  P.computeNormals();
  // tikuv va qutblar: ikki chetdagi normallar o'rtachalanadi (yorug'likda chiziq ko'rinmasin)
  P._seamFor = (Q) => () => {
    const N = Q.nrm, X = Q.pos;
    if (closedU) for (let j = 0; j <= nv; j++) {
      const a = j * cols * 3, b = (j * cols + nu) * 3;
      _n.set(N[a] + N[b], N[a + 1] + N[b + 1], N[a + 2] + N[b + 2]).normalize();
      N[a] = N[b] = _n.x; N[a + 1] = N[b + 1] = _n.y; N[a + 2] = N[b + 2] = _n.z;
    }
    if (closedV) for (let i = 0; i <= nu; i++) {      // yopiq halqa (masalan qalpoq mo'ynasi): boshi va oxiri bitta tikuv
      const a = i * 3, b = (nv * cols + i) * 3;
      _n.set(N[a] + N[b], N[a + 1] + N[b + 1], N[a + 2] + N[b + 2]).normalize();
      N[a] = N[b] = _n.x; N[a + 1] = N[b + 1] = _n.y; N[a + 2] = N[b + 2] = _n.z;
    }
    if (!closedV) for (const j of [0, nv]) {
      const r = j * cols * 3; let deg = true;
      for (let i = 1; i <= nu && deg; i++) if (Math.abs(X[r + i * 3] - X[r]) + Math.abs(X[r + i * 3 + 1] - X[r + 1]) + Math.abs(X[r + i * 3 + 2] - X[r + 2]) > 1e-6) deg = false;
      if (!deg) continue;
      _n.set(0, 0, 0); for (let i = 0; i <= nu; i++) _n.x += N[r + i * 3], _n.y += N[r + i * 3 + 1], _n.z += N[r + i * 3 + 2];
      _n.normalize(); for (let i = 0; i <= nu; i++) { N[r + i * 3] = _n.x; N[r + i * 3 + 1] = _n.y; N[r + i * 3 + 2] = _n.z; }
    }
  };
  P._seam = P._seamFor(P); P._seam();
  if (orient) {        // normallar tashqariga qarasin
    let cx = 0, cy = 0, cz = 0; for (let i = 0; i < n; i++) { cx += P.pos[i * 3]; cy += P.pos[i * 3 + 1]; cz += P.pos[i * 3 + 2]; }
    cx /= n; cy /= n; cz /= n; let s = 0;
    for (let i = 0; i < n; i++) s += (P.pos[i * 3] - cx) * P.nrm[i * 3] + (P.pos[i * 3 + 1] - cy) * P.nrm[i * 3 + 1] + (P.pos[i * 3 + 2] - cz) * P.nrm[i * 3 + 2];
    if (s < 0) P.flip();
  }
  return P;
}

// Egri chiziq bo'ylab "loft": spine(t, out), section(t, θ) → [x, y] (X — yon, Y — "tepa" yo'nalish).
// Kesim ramkalari parallel ko'chirish bilan quriladi: egilgan oyoq, bo'yin, soqol tolalari buralib ketmaydi.
export function loft(nT, nA, spine, section, { up = UP, twist = null, orient = false } = {}) {
  const pts = [], X = [], Y = [];
  for (let j = 0; j <= nT; j++) pts.push(spine(j / nT, new V3()));
  const closed = pts[0].distanceTo(pts[nT]) < 1e-5;
  const T = pts.map((p, j) => new V3().subVectors(pts[j < nT ? j + 1 : closed ? 1 : nT], pts[j > 0 ? j - 1 : closed ? nT - 1 : 0]).normalize());
  let x = new V3().crossVectors(up, T[0]);
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0).cross(T[0]);
  x.normalize();
  for (let j = 0; j <= nT; j++) {
    x.addScaledVector(T[j], -x.dot(T[j])).normalize();
    const xx = x.clone(), yy = new V3().crossVectors(T[j], xx);
    if (twist) { const a = twist(j / nT), c = Math.cos(a), s = Math.sin(a); const x2 = xx.clone().multiplyScalar(c).addScaledVector(yy, s); yy.multiplyScalar(c).addScaledVector(xx, -s); xx.copy(x2); }
    X.push(xx); Y.push(yy);
  }
  const P = grid(nA, nT, (u, v, out) => {
    const j = Math.round(v * nT), s = section(v, u * TAU);
    out.copy(pts[j]).addScaledVector(X[j], s[0]).addScaledVector(Y[j], s[1]);
  }, { orient, closedV: closed });
  P.frames = { pts, X, Y, T };
  return P;
}
// kesim: ellips (yuqori/pastki radiuslari alohida), superellips darajasi bilan
export const ell = (rx, ryT, ryB = ryT, cy = 0, pw = 2) => (a) => {
  const c = Math.cos(a), s = Math.sin(a), e = 2 / pw;
  return [rx * Math.sign(c) * Math.pow(Math.abs(c), e), cy + (s > 0 ? ryT : ryB) * Math.sign(s) * Math.pow(Math.abs(s), e)];
};
// egri chiziq (nuqtalar ro'yxatidan) → spine funksiyasi
export function curve(points, closed = false, type = "centripetal") {
  const c = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new V3(...p))), closed, type);
  return (t, out) => c.getPointAt(Math.min(1, Math.max(0, t)), out);
}
// tolasimon naycha: radius funksiyasi bilan (uchi yumaloq)
export const tube = (nT, nA, spine, rFn, opts) => loft(nT, nA, spine, (t, a) => { const r = rFn(t); return [Math.cos(a) * r, Math.sin(a) * r]; }, opts);
// uchlari yumaloq radius profili: r0 — asos, r1 — uch, a/b — yumaloqlanish ulushi
export const rounded = (r0, r1, a = 0.08, b = 0.12) => (t) => {
  const base = mix(r0, r1, t);
  const ka = a > 0 ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(1, t / a), 2))) : 1;
  const kb = b > 0 ? Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(1, (1 - t) / b), 2))) : 1;
  return base * Math.min(ka, kb);
};

// SDF shaklini sferaga "o'rash": markazdan nurlar bo'yicha sirt topiladi, normal — gradientdan (juda silliq)
export function wrap(nu, nv, sdf, cx, cy, cz, rMax) {
  const P = grid(nu, nv, (u, v, out) => {
    const th = u * TAU, ph = v * Math.PI, dx = Math.sin(ph) * Math.sin(th), dy = Math.cos(ph), dz = Math.sin(ph) * Math.cos(th);
    let lo = 0, hi = rMax;
    for (let k = 0; k < 17; k++) { const m = (lo + hi) / 2; if (sdf(cx + dx * m, cy + dy * m, cz + dz * m) < 0) lo = m; else hi = m; }
    const r = (lo + hi) / 2; out.set(cx + dx * r, cy + dy * r, cz + dz * r);
  }, { orient: true });
  // normal — gradientdan; nuqta sirtda (f≈0) bo'lgani uchun oldinga farq yetarli (3 ta hisob)
  const e = 1e-3;
  for (let i = 0; i < P.n; i++) {
    const x = P.pos[i * 3], y = P.pos[i * 3 + 1], z = P.pos[i * 3 + 2], f0 = sdf(x, y, z);
    _n.set(sdf(x + e, y, z) - f0, sdf(x, y + e, z) - f0, sdf(x, y, z + e) - f0).normalize();
    if (_n.lengthSq() > 0.5) _n.toArray(P.nrm, i * 3);
  }
  P.sdf = sdf;
  return P;
}

// three.js geometriyasidan bo'lak
export function fromGeometry(geo) {
  const g = geo.index ? geo : geo.setIndex([...Array(geo.attributes.position.count).keys()]);
  const P = new Part(g.attributes.position.count, Uint32Array.from(g.index.array));
  P.pos.set(g.attributes.position.array);
  if (g.attributes.normal) P.nrm.set(g.attributes.normal.array); else P.computeNormals();
  if (g.attributes.uv) { P.uv.set(g.attributes.uv.array); P.par.set(g.attributes.uv.array); }
  return P;
}

/* ---------- yumshoq soya (AO): yaqin sharlar yuzani qoraytiradi (burmalar, qo'ltiq, soqol osti) ---------- */
export function bakeAO(parts, occ, strength = 1, floorY = null) {
  const O = new Float64Array(occ.length * 4); occ.forEach((o, k) => O.set(o, k * 4));
  const no = occ.length;
  for (const P of parts) for (let i = 0; i < P.n; i++) {
    const px = P.pos[i * 3], py = P.pos[i * 3 + 1], pz = P.pos[i * 3 + 2], nx = P.nrm[i * 3], ny = P.nrm[i * 3 + 1], nz = P.nrm[i * 3 + 2];
    let o = 0;
    for (let k = 0; k < no; k++) {
      const r = O[k * 4 + 3], r2 = r * r, dx = O[k * 4] - px, dy = O[k * 4 + 1] - py, dz = O[k * 4 + 2] - pz, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < r2 * 1.02 || d2 > r2 * 64) continue;      // ichida yoki juda uzoqda (hissasi sezilmaydi)
      const dn = dx * nx + dy * ny + dz * nz;
      if (dn > 0) o += (r2 / d2) * dn / Math.sqrt(d2);
    }
    if (floorY != null) o += 0.35 * Math.max(0, -ny) * Math.exp(-(py - floorY) * 4);
    const k = 1 - strength * Math.min(0.75, o * 0.85);
    P.col[i * 3] *= k; P.col[i * 3 + 1] *= k; P.col[i * 3 + 2] *= k;
  }
}

/* ---------- birlashtirish ---------- */
export function merge(parts) {
  let n = 0, m = 0; for (const P of parts) { n += P.n; m += P.idx.length; }
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3);
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), idx = n > 65535 ? new Uint32Array(m) : new Uint16Array(m);
  let o = 0, f = 0;
  for (const P of parts) {
    pos.set(P.pos, o * 3); nrm.set(P.nrm, o * 3); uv.set(P.uv, o * 2); col.set(P.col, o * 3); si.set(P.si, o * 4); sw.set(P.sw, o * 4);
    for (let k = 0; k < P.idx.length; k++) idx[f + k] = P.idx[k] + o;
    o += P.n; f += P.idx.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

// Material bo'yicha bo'laklar to'plami
export class Kit {
  constructor() { this.parts = {}; }
  add(mat, ...ps) { (this.parts[mat] ||= []).push(...ps); return ps[0]; }
  all() { return Object.values(this.parts).flat(); }
}

/* ---------- og'irlik yordamchilari ---------- */
// segment bo'ylab ikki suyak orasida silliq o'tish (masalan tirsak): t — loft parametri
export const blend2 = (b0, b1, t0, t1) => (p, u, t) => { const w = sstep(t0, t1, t); return [[b0, 1 - w], [b1, w]]; };
export const blend3 = (b0, b1, b2, a0, a1, c0, c1) => (p, u, t) => {
  const w1 = sstep(a0, a1, t), w2 = sstep(c0, c1, t);
  return [[b0, 1 - w1], [b1, w1 * (1 - w2)], [b2, w1 * w2]];
};
