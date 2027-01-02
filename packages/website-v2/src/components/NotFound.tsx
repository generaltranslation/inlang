import { Link } from "@tanstack/react-router";
import { Arrow, button } from "./buttons";
import { DitherCanvas } from "./dither/DitherCanvas";
import { paragliderScene } from "./dither/scenes";
import { m } from "../paraglide/messages";

export function NotFound() {
  return (
    <div className="rail relative">
      <div className="gutter relative z-10 flex flex-col items-start pt-14 pb-8 lg:min-h-[600px] lg:max-w-[560px] lg:justify-center lg:py-20">
        <p className="text-[20px] font-medium text-brand">404</p>
        <h1 className="mt-3 text-[42px] leading-[1.05] font-medium tracking-[-0.045em] md:text-[60px]">
          {m.not_found_heading()}
        </h1>
        <p className="mt-4 max-w-[420px] text-[18px] leading-[1.6] text-pretty text-ink-muted">
          {m.not_found_description()}
        </p>
        <Link to="/" className={`mt-8 ${button.ink}`}>
          {m.not_found_back_home()}
          <Arrow />
        </Link>
      </div>
      <div className="relative h-[320px] sm:h-[400px] lg:absolute lg:inset-0 lg:h-auto">
        <DitherCanvas scene={paragliderScene} animate />
      </div>
    </div>
  );
}
