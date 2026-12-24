// The light of a bright studio, painted straight into a small panorama: a big soft window above and in front, a dimmer
// one on the left, a pale floor. Rounded and metal parts reflect it. No picture is downloaded.
import { DataTexture, EquirectangularReflectionMapping, FloatType, LinearFilter, LinearSRGBColorSpace, RGBAFormat } from "three";

export function studioPanorama(): DataTexture {
  const w = 64;
  const h = 32;
  const px = new Float32Array(w * h * 4);
  const soft = (d: number, r: number) => Math.max(0, 1 - (d / r) ** 2) ** 2;
  for (let y = 0; y < h; y++) {
    // Row 0 is straight down, the last row straight up.
    const up = (y + 0.5) / h - 0.5;
    for (let x = 0; x < w; x++) {
      const around = (x + 0.5) / w;
      const gap = (at: number) => Math.min(Math.abs(around - at), 1 - Math.abs(around - at));
      const base = up > 0 ? 0.75 + 0.7 * up * 2 : 0.62 + 0.26 * up * 2;
      // Across the panorama: 0.5 looks along +x, 0.75 along +z (the side the models are cut open on), 0 along -x.
      const window1 = 4.6 * soft(Math.hypot(gap(0.69) * 1.7, up - 0.2), 0.26);
      const window2 = 2.2 * soft(Math.hypot(gap(0.96) * 2, up - 0.14), 0.18);
      const top = 2.6 * soft(0.5 - up, 0.16);
      const v = base + window1 + window2 + top;
      px.set([v * 0.985, v, v * (up > 0 ? 1.03 : 1.0), 1], (y * w + x) * 4);
    }
  }
  const t = new DataTexture(px, w, h, RGBAFormat, FloatType);
  t.mapping = EquirectangularReflectionMapping;
  t.colorSpace = LinearSRGBColorSpace;
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
