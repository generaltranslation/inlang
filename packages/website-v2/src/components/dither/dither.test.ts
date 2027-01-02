import { describe, expect, it } from "vitest";
import { bayerThresholds, pack } from "./dither";
import { areaScene } from "./scenes";

describe("bayerThresholds", () => {
  it("uses every level once, so tones stay even", () => {
    const levels = Array.from(bayerThresholds(3), (v) => v * 64 - 0.5);
    expect(levels.sort((a, b) => a - b)).toEqual(
      Array.from({ length: 64 }, (_, i) => i),
    );
  });
});

describe("pack", () => {
  it("stores colors as opaque ABGR", () => {
    expect(pack("#e55027")).toBe(0xff2750e5);
  });
});

describe("areaScene", () => {
  it("leaves cells above the line transparent", () => {
    const { shade } = areaScene([
      [0, 0.5],
      [1, 0.5],
    ])({ width: 100, height: 100, time: 0 });
    expect(shade(50, 40, 0)).toBe(0);
    expect(shade(50, 51, 0)).not.toBe(0);
  });
});
