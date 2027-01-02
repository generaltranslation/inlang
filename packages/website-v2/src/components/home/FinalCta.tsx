import { Link } from "@tanstack/react-router";
import { button } from "../buttons";
import { DitherCanvas } from "../dither/DitherCanvas";
import { canopyScene } from "../dither/scenes";
import { m } from "../../paraglide/messages";
import { docsHome } from "../../documentation/docsHome";

export function FinalCta() {
  return (
    <>
      <div aria-hidden="true" className="hatch" />
      <section className="relative overflow-hidden bg-ink text-paper">
        <div className="relative h-[200px] md:absolute md:inset-0 md:h-auto">
          <DitherCanvas scene={canopyScene} animate />
        </div>
        <div className="page relative py-12 md:py-24">
          <h2 className="max-w-[600px] text-[34px] leading-[1.08] font-medium tracking-[-0.04em] text-balance md:text-[48px]">
            {m.home_final_cta_heading()}
          </h2>
          <p className="mt-4 max-w-[460px] text-[17px] leading-[1.6] text-pretty text-white/75">
            {m.home_final_cta_body()}
          </p>
          <div className="mt-8 flex max-w-[500px] flex-wrap items-center gap-3">
            <a href="https://paraglidejs.com" className={button.primary}>
              <img
                src="/images/home/paraglide.png"
                alt=""
                width={24}
                height={24}
                className="h-6 w-6 rounded-md bg-white object-contain p-0.5"
              />
              {m.home_hero_get_started()}
            </a>
            <Link {...docsHome} className={button.onInk}>
              {m.home_final_cta_docs()}
            </Link>
            <a
              href="https://paraglidejs.com/sveltekit"
              className={button.onInk}
            >
              {m.home_hero_sveltekit_guide()}
            </a>
            <a
              href="https://paraglidejs.com/tanstack-start"
              className={button.onInk}
            >
              {m.home_hero_tanstack_guide()}
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
