import { Link } from "@tanstack/react-router";
import { m } from "../../paraglide/messages";
import { docsHome } from "../../documentation/docsHome";

export function FinalCta() {
  return (
    <section className="mx-auto max-w-[1120px] px-4 pt-24 pb-24 sm:px-6 md:pt-[120px]">
      <div className="flex flex-col items-start gap-[18px] rounded-[22px] bg-ink px-7 py-12 text-paper sm:px-14">
        <h2 className="max-w-[760px] text-[32px] leading-[1.1] font-bold tracking-[-0.035em] text-balance sm:text-[40px]">
          {m.home_final_cta_heading()}
        </h2>
        <p className="max-w-[620px] text-[16px] text-[#b8bdc4]">
          {m.home_final_cta_body()}
        </p>
        <div className="flex flex-wrap items-center gap-3.5 pt-1">
          <a
            href="https://paraglidejs.com"
            className="rounded-[10px] bg-paper px-6 py-3 text-[15px] font-semibold text-ink transition-opacity hover:opacity-85"
          >
            {m.home_hero_get_started()}
          </a>
          <a
            href="https://paraglidejs.com/sveltekit"
            className="rounded-[10px] border border-[#3a3f46] px-4 py-3 text-[14.5px] font-medium text-paper transition-colors hover:border-[#6a717a]"
          >
            {m.home_hero_sveltekit_guide()} →
          </a>
          <a
            href="https://paraglidejs.com/tanstack-start"
            className="rounded-[10px] border border-[#3a3f46] px-4 py-3 text-[14.5px] font-medium text-paper transition-colors hover:border-[#6a717a]"
          >
            {m.home_hero_tanstack_guide()} →
          </a>
          <Link
            {...docsHome}
            className="px-2 py-3 text-[14.5px] font-medium text-[#b8bdc4] underline underline-offset-4 transition-colors hover:text-paper"
          >
            {m.home_final_cta_docs()}
          </Link>
        </div>
      </div>
    </section>
  );
}
