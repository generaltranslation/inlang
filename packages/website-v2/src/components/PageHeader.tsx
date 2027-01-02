import type { ReactNode } from "react";
import { DitherCanvas } from "./dither/DitherCanvas";
import { canopyScene } from "./dither/scenes";

/** Title band of the tools, plugins and blog pages, under a dithered canopy. */
export function PageHeader({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="relative overflow-hidden">
      <div className="relative h-[120px] border-b border-line md:absolute md:inset-0 md:h-auto md:border-0">
        <DitherCanvas scene={canopyScene} animate />
      </div>
      <div className="page relative py-10 md:py-20">
        <h1 className="max-w-[640px] text-[38px] leading-[1.05] font-medium tracking-[-0.045em] text-balance md:text-[54px]">
          {title}
        </h1>
        {children}
      </div>
    </header>
  );
}
