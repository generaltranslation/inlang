import { Section, SectionHead } from "./Section";
import { DitherCanvas } from "../dither/DitherCanvas";
import { windScene } from "../dither/scenes";
import { m } from "../../paraglide/messages";

/** Fink, the web editor for translators, shown with a real screenshot. */
export function TranslatorsSection() {
  return (
    <Section>
      <SectionHead
        title={m.home_translators_heading()}
        lead={m.home_translators_lead()}
      />
      <a
        href="https://fink.inlang.com"
        className="relative flex justify-center overflow-hidden px-4 pt-10 sm:px-12 md:pt-16"
      >
        <DitherCanvas scene={windScene} />
        <img
          src="/images/home/fink-editor.webp"
          width={700}
          height={578}
          alt={m.home_translators_img_alt({ placeholder: "{count}" })}
          className="relative block h-auto w-full max-w-[760px] rounded-t-md border border-b-0 border-line-strong"
          loading="lazy"
        />
      </a>
    </Section>
  );
}
