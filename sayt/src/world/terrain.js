// Yer yuzasi balandligi: archa atrofi tekis, uzoqda tepaliklar va tog'lar
import { fbm, ridged, smooth } from "../core/math.js";

export function groundH(x, z) {
  const d = Math.hypot(x, z);
  let h = (fbm(x * 0.012, z * 0.012) - 0.5) * 14 * smooth(25, 90, d);              // yumshoq tepaliklar
  h += (fbm(x * 0.05 + 7, z * 0.05) - 0.5) * 1.2;                                      // mayda notekislik
  h += ridged(x * 0.004 + 3, z * 0.004 + 9) * 380 * smooth(380, 900, d);              // uzoq tog'lar
  return h * smooth(6, 22, d) + (1 - smooth(6, 22, d)) * 0;                            // archa atrofi tekis
}
