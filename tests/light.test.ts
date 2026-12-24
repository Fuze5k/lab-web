import { describe, expect, it } from "vitest";
import { bakeLight, brightness } from "../src/viewer/room-light";
import { fromByte, readLight, SIZES, toByte } from "../src/viewer/studio-light";

describe("studio light", () => {
  const text = bakeLight();
  const seen = SIZES.map((size) => Array.from({ length: 6 }, () => new Float64Array(size * size).fill(NaN)));
  readLight(text, (level, face, x, y, byte) => (seen[level][face][y * SIZES[level] + x] = fromByte(byte)));
  it("unpacks to one value for every point of every level", () => {
    for (const level of seen) for (const face of level) for (const v of face) if (!(v >= 0.25 && v <= 16)) throw new Error(`no value: ${v}`);
  });
  it("the sharp level is the formula itself: brighter above and in front than below and behind", () => {
    // Middle of the faces +y, -y, +z, -z; one row above it, because the light changes at the horizon.
    const middle = (face: number) => seen[0][face][31 * 64 + 32];
    expect(middle(2)).toBeCloseTo(brightness(0, 1, 0), 1);
    expect(middle(4)).toBeCloseTo(brightness(0, 1 / 64, 1), 1);
    expect(middle(2)).toBeGreaterThan(middle(3));
    expect(middle(4)).toBeGreaterThan(middle(5));
  });
  it("every level is smoother than the one before", () => {
    const spread = seen.map((level) => {
      const all = level.flatMap((f) => [...f]);
      return Math.max(...all) / Math.min(...all);
    });
    for (let i = 1; i < spread.length; i++) expect(spread[i]).toBeLessThan(spread[i - 1]);
  });
  it("bytes keep the brightness within two percent", () => {
    for (let v = 0.3; v < 10; v *= 1.07) expect(Math.abs(fromByte(toByte(v)) / v - 1)).toBeLessThan(0.02);
  });
});
