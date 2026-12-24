// Unpacks the studio light worked out in room-light.ts when the site was built.
import { CompressedCubeTexture, CubeReflectionMapping, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, RGBAFormat } from "three";

/** Side of a cube face at each level, from a mirror to a fully dull surface. */
export const SIZES = [64, 32, 16, 8];

// A byte holds the logarithm of the brightness, from 1/4 to 16: steps of under 2 %.
export const toByte = (v: number) => Math.max(0, Math.min(255, Math.round(((Math.log2(v) + 2) / 6) * 255)));
export const fromByte = (b: number) => 2 ** ((b / 255) * 6 - 2);

/** Calls `put` with the brightness (as a byte) of every point. */
export function readLight(text: string, put: (level: number, face: number, x: number, y: number, byte: number) => void) {
  let at = 0;
  let b = 128;
  SIZES.forEach((size, level) => {
    for (let face = 0; face < 6; face++)
      for (let y = 0; y < size; y++)
        for (let i = 0; i < size; i++) {
          const c = text.charCodeAt(at++);
          if (c === 126) {
            b = Number.parseInt(text.slice(at, at + 2), 16);
            at += 2;
          } else b += c - 63;
          put(level, face, y % 2 ? size - 1 - i : i, y, b);
        }
  });
}

export function studioLight(text: string): CompressedCubeTexture {
  // White with a touch of blue.
  const tones = Array.from({ length: 256 }, (_, b) => [0.985, 1, 1.015].map((tint) => DataUtils.toHalfFloat(fromByte(b) * tint)));
  const one = DataUtils.toHalfFloat(1);
  const faces = Array.from({ length: 6 }, () => ({ width: SIZES[0], height: SIZES[0], mipmaps: SIZES.map((size) => ({ data: new Uint16Array(size * size * 4).fill(one), width: size, height: size })) }));
  readLight(text, (level, face, x, y, byte) => faces[face].mipmaps[level].data.set(tones[byte], (y * SIZES[level] + x) * 4));
  const light = new CompressedCubeTexture(faces as never, RGBAFormat as never, HalfFloatType);
  light.mapping = CubeReflectionMapping;
  light.colorSpace = LinearSRGBColorSpace;
  light.minFilter = LinearMipmapLinearFilter;
  light.magFilter = LinearFilter;
  light.generateMipmaps = false;
  // Tells three.js that the levels already are blurred copies for growing roughness.
  (light as unknown as { isPMREMTexture: boolean }).isPMREMTexture = true;
  light.needsUpdate = true;
  return light;
}
