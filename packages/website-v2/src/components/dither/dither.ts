/**
 * Ordered (Bayer) dithering. One canvas pixel is one cell, and CSS scales the
 * canvas up so the cells stay crisp squares.
 */

/** Builds a 2^n × 2^n Bayer matrix as thresholds between 0 and 1. */
export function bayerThresholds(n: number): Float32Array {
  let size = 1;
  let matrix = [0];
  for (let step = 0; step < n; step++) {
    const next = Array.from({ length: size * size * 4 }, () => 0);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const value = matrix[y * size + x]! * 4;
        next[y * size * 2 + x] = value;
        next[y * size * 2 + x + size] = value + 2;
        next[(y + size) * size * 2 + x] = value + 3;
        next[(y + size) * size * 2 + x + size] = value + 1;
      }
    }
    matrix = next;
    size *= 2;
  }
  return Float32Array.from(matrix, (v) => (v + 0.5) / matrix.length);
}

const THRESHOLDS = bayerThresholds(3);

/** A packed color for ImageData. 0 is transparent. */
export type Color = number;

/** "#rrggbb" to the little-endian ABGR integer that ImageData stores. */
export function pack(hex: string): Color {
  const rgb = parseInt(hex.slice(1), 16);
  return (
    (0xff000000 |
      ((rgb & 0xff) << 16) |
      (rgb & 0xff00) |
      ((rgb >> 16) & 0xff)) >>>
    0
  );
}

export type Frame = {
  /** Size in CSS pixels. */
  width: number;
  height: number;
  /** Seconds since the animation started. */
  time: number;
};

/** Colors one cell. `threshold` is the cell's Bayer value between 0 and 1. */
export type Shader = (x: number, y: number, threshold: number) => Color;

export type Scene = (frame: Frame) => {
  shade: Shader;
  /** Draws pixel-precise details over the shaded cells. */
  overlay?: (plot: (x: number, y: number, color: Color) => void) => void;
};

/** Draws one frame. Does nothing where canvas is unavailable. */
export function drawScene(
  canvas: HTMLCanvasElement,
  scene: Scene,
  cell: number,
  time: number,
) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const columns = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const context = canvas.getContext("2d");
  if (!context || columns === 0 || rows === 0) return;

  if (canvas.width !== columns) canvas.width = columns;
  if (canvas.height !== rows) canvas.height = rows;

  const image = context.createImageData(columns, rows);
  const pixels = new Uint32Array(image.data.buffer);
  const { shade, overlay } = scene({ width, height, time });

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      pixels[row * columns + column] = shade(
        (column + 0.5) * cell,
        (row + 0.5) * cell,
        THRESHOLDS[(row & 7) * 8 + (column & 7)]!,
      );
    }
  }
  overlay?.((x, y, color) => {
    const column = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    if (column < 0 || row < 0 || column >= columns || row >= rows) return;
    pixels[row * columns + column] = color;
  });

  context.putImageData(image, 0, 0);
}
