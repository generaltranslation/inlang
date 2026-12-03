import { Section, SectionHeading, SectionLead } from "./Section";
import { m } from "../../paraglide/messages";

/** Fink, the web editor for translators, shown with a real screenshot. */
export function TranslatorsSection() {
  return (
    <Section>
      <SectionHeading>{m.home_translators_heading()}</SectionHeading>
      <SectionLead>{m.home_translators_lead()}</SectionLead>
      <a
        href="https://fink.inlang.com"
        className="mt-5 flex justify-center overflow-hidden rounded-[22px] bg-[#f1eee7] px-5 pt-10 sm:px-12 sm:pt-12"
      >
        <img
          src="/images/home/fink-editor.webp"
          width={700}
          height={578}
          alt={m.home_translators_img_alt({ placeholder: "{count}" })}
          className="block h-auto w-full max-w-[760px] rounded-t-xl shadow-[0_12px_32px_rgba(21,23,27,0.1)]"
          loading="lazy"
        />
      </a>
    </Section>
  );
}
