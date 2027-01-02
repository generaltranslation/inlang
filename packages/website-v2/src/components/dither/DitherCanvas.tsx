import { useEffect, useRef } from "react";
import { drawScene, type Scene } from "./dither";

const FRAME_MS = 1000 / 15;

/**
 * Decorative dithered artwork that fills its container. With `animate`, it
 * moves while visible and stays still for people who prefer reduced motion.
 */
export function DitherCanvas({
  scene,
  cell = 3,
  animate = false,
  className = "",
}: {
  scene: Scene;
  cell?: number;
  animate?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;

    let time = 0;
    let handle = 0;
    let last = 0;
    const draw = () => drawScene(canvas, scene, cell, time);

    const tick = (now: number) => {
      handle = requestAnimationFrame(tick);
      if (now - last < FRAME_MS) return;
      // A hidden tab or offscreen canvas resumes where it stopped.
      time += Math.min(now - last, 100) / 1000;
      last = now;
      draw();
    };

    const resize = new ResizeObserver(draw);
    resize.observe(canvas);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    const sync = () => {
      cancelAnimationFrame(handle);
      if (animate && visible && !reducedMotion.matches) {
        last = performance.now();
        handle = requestAnimationFrame(tick);
      }
    };
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      sync();
    });
    intersection.observe(canvas);
    reducedMotion.addEventListener("change", sync);

    return () => {
      cancelAnimationFrame(handle);
      resize.disconnect();
      intersection.disconnect();
      reducedMotion.removeEventListener("change", sync);
    };
  }, [scene, cell, animate]);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full [image-rendering:pixelated] ${className}`}
    />
  );
}
