import { pack, type Color, type Scene } from "./dither";

const BRIGHT = pack("#e55027");
const BRAND = pack("#c8400c");
const DEEP = pack("#8f260a");
const GOLD = pack("#ffbd54");
const PALE_GOLD = pack("#ffe0a8");
const WIRE = pack("#d78759");
const PEACH = pack("#fed6bb");
const INK = pack("#14100e");
const CLEAR: Color = 0;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** Slow drifting bands between 0 and 1, used as wind and cloud. */
function wind(x: number, y: number, time: number): number {
  const a = Math.sin(x * 0.006 + y * 0.011 + time * 0.25);
  const b = Math.sin(x * 0.013 - y * 0.009 - time * 0.18 + a * 1.4);
  const c = Math.sin(y * 0.021 + x * 0.003 + b);
  return (a + b + c) / 6 + 0.5;
}

/** Pilot sprite: H helmet, B body, S skin, L leg. */
const PILOT = [
  "..HHH..",
  "..HHS..",
  "B..S..B",
  ".BBBBB.",
  "..BBB..",
  "..BBBB.",
  "..LLLLL",
  "......L",
  "......L",
];
const PILOT_COLORS: Record<string, Color> = {
  H: BRAND,
  B: BRIGHT,
  S: GOLD,
  L: INK,
};

const RIBS = 13;

/** Widest area a composition uses, in CSS pixels. */
const COLUMN = 1200;

type Canopy = {
  /** Middle of the line between the two wing tips. */
  x: number;
  y: number;
  radius: number;
  tilt: number;
  time: number;
};

/** Colors a point on the canopy, or returns 0 outside it. */
function canopyColor(
  { x: cx, y: cy, radius, tilt, time }: Canopy,
  px: number,
  py: number,
  threshold: number,
): Color {
  const dx = px - cx;
  const dy = py - cy;
  const x = (dx * Math.cos(tilt) + dy * Math.sin(tilt)) / radius;
  const y = (dy * Math.cos(tilt) - dx * Math.sin(tilt)) / radius;
  if (x <= -1 || x >= 1 || y > 0.02) return CLEAR;

  const arc = Math.sqrt(1 - x * x);
  const ribs = (Math.asin(x) / Math.PI + 0.5) * RIBS;
  const rib = Math.floor(ribs);
  const puff = Math.sin((ribs - rib) * Math.PI);
  const breath = Math.sin(time * 1.3 + rib * 0.55) * 0.006;

  const top = -(0.62 + breath) * arc - 0.022 * puff;
  const bottom = -0.3 * arc - 0.03 * puff;
  const inner = -0.19 * arc - 0.02 * puff;
  if (y < top || y > inner) return CLEAR;

  // The far side of the wing, seen from below.
  if (y > bottom) {
    return threshold < 0.3 ? BRAND : DEEP;
  }

  const depth = (y - top) / (bottom - top);
  const light = 0.34 + 0.5 * puff - 0.55 * depth - 0.2 * x;
  if (rib % 2 === 0) {
    if (light - 0.42 > threshold) return GOLD;
    return light + 0.42 > threshold ? BRIGHT : DEEP;
  }
  if (light - 0.3 > threshold) return PALE_GOLD;
  return light + 0.55 > threshold ? GOLD : BRIGHT;
}

/** A paraglider over drifting wind. On wide canvases it flies on the right. */
export const paragliderScene: Scene = ({ width, height, time }) => {
  const wide = width >= 900;
  // The artwork spans the window but lines up with the page column.
  const column = Math.min(width, COLUMN);
  const left = (width - column) / 2;
  const radius = wide
    ? Math.min(column * 0.235, height * 0.52)
    : Math.min(width * 0.42, height * 0.52);
  const canopy: Canopy = {
    x: left + column * (wide ? 0.75 : 0.5) + Math.sin(time * 0.35) * 8,
    y: (wide ? height * 0.52 : height * 0.5) + Math.sin(time * 0.6) * 6,
    radius,
    tilt: -0.13 + Math.sin(time * 0.45) * 0.035,
    time,
  };
  const cos = Math.cos(canopy.tilt);
  const sin = Math.sin(canopy.tilt);
  const place = (x: number, y: number) =>
    [
      canopy.x + (x * cos - y * sin) * radius,
      canopy.y + (y * cos + x * sin) * radius,
    ] as const;

  return {
    shade(x, y, threshold) {
      const color = canopyColor(canopy, x, y, threshold);
      if (color !== CLEAR) return color;
      // Keep the left half clear for the headline on wide canvases.
      const reach = wide ? smooth(0.42, 0.95, (x - left) / column) : 0.8;
      const cloud =
        wind(x, y * 1.6, time) * 0.75 + smooth(0.45, 1, y / height) * 0.35;
      return (cloud - 0.42) * reach > threshold ? PEACH : CLEAR;
    },
    overlay(plot) {
      const line = (
        from: readonly [number, number],
        to: readonly [number, number],
      ) => {
        const steps = Math.ceil(
          Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])) / 2,
        );
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          plot(
            from[0] + (to[0] - from[0]) * t,
            from[1] + (to[1] - from[1]) * t,
            WIRE,
          );
        }
      };
      const unit = Math.max(3, Math.round(radius / 90) * 3);
      const [pilotX, pilotY] = place(0.02, 0.5);
      for (let i = 1; i < RIBS; i++) {
        const x = Math.sin((i / RIBS - 0.5) * Math.PI);
        const side = i < RIBS / 2 ? -3 : 3;
        line(place(x, -0.19 * Math.sqrt(1 - x * x)), [
          pilotX + side * unit,
          pilotY + 2 * unit,
        ]);
      }
      PILOT.forEach((row, rowIndex) => {
        [...row].forEach((key, columnIndex) => {
          const color = PILOT_COLORS[key];
          if (!color) return;
          for (let y = 0; y < unit; y++) {
            for (let x = 0; x < unit; x++) {
              plot(
                pilotX + (columnIndex - 3.5) * unit + x,
                pilotY + rowIndex * unit + y,
                color,
              );
            }
          }
        });
      });
    },
  };
};

/** A cropped canopy on the right, for page headers and the closing banner. */
export const canopyScene: Scene = ({ width, height, time }) => {
  const wide = width >= 700;
  const column = Math.min(width, COLUMN);
  const radius = column * (wide ? 0.37 : 0.62);
  const canopy: Canopy = {
    x: width - column * (wide ? 0.05 : 0.3),
    y: wide ? height * 0.5 + radius * 0.36 : height * 0.5 + radius * 0.26,
    radius,
    tilt: -0.24,
    time,
  };
  return {
    shade: (x, y, threshold) => canopyColor(canopy, x, y, threshold),
  };
};

/** Wind that gathers at the left and right edges. `seed` varies the pattern. */
export const createWindScene =
  (seed: number): Scene =>
  ({ width, height, time }) => ({
    shade(x, y, threshold) {
      const edge = Math.abs(x / width - 0.5) * 2;
      const field = wind(x * 1.1, y, time + seed);
      const reach = 0.25 + smooth(0.1, 1, edge) * 0.75;
      const tone = (field - 0.25) * 1.25 * reach;
      if (tone - 0.5 > threshold * 0.6) return GOLD;
      return tone + smooth(0.5, 1, y / height) * 0.08 > threshold
        ? PEACH
        : CLEAR;
    },
  });

/** Backdrop behind a centered panel. */
export const windScene = createWindScene(4);

/** Close-up of two canopy ribs, as cover art for posts without an image. */
export const createCoverScene =
  (seed: number): Scene =>
  ({ width, height, time }) => {
    const canopy: Canopy = {
      x: width * (0.5 + Math.sin(seed * 2.4) * 0.7),
      y: height * (1.5 + Math.cos(seed * 1.7) * 0.25),
      radius: width * 1.5,
      tilt: Math.sin(seed * 1.9) * 0.45,
      time,
    };
    return {
      shade: (x, y, threshold) => canopyColor(canopy, x, y, threshold),
    };
  };

/** Fills the area under a line. `points` are fractions of width and height. */
export function areaScene(
  points: ReadonlyArray<readonly [number, number]>,
): Scene {
  return ({ width, height }) => ({
    shade(x, y, threshold) {
      const position = clamp(x / width) * (points.length - 1);
      const index = Math.min(points.length - 2, Math.floor(position));
      const from = points[index];
      const to = points[index + 1];
      if (!from || !to) return CLEAR;
      const line = (from[1] + (to[1] - from[1]) * (position - index)) * height;
      if (y < line) return CLEAR;
      const fade = 1 - (y - line) / Math.max(1, height - line);
      // Taller parts of the curve carry more ink.
      const tone = fade * (0.25 + 0.6 * (1 - line / height));
      if (tone - 0.45 > threshold) return BRIGHT;
      return tone + 0.06 > threshold ? GOLD : CLEAR;
    },
  });
}
