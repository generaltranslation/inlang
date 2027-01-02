import type { ReactNode } from "react";
import { withLocalePrefix } from "../../i18n/config";
import { getLocale } from "../../paraglide/runtime";
import { Section, SectionHeading } from "./Section";
import { m } from "../../paraglide/messages";

type FaqLink = { text: string; href: string };

const GT_FAQ_LINK: FaqLink = {
  text: "General Translation",
  href: "https://generaltranslation.com/?utm_source=inlang&utm_medium=website&utm_content=home-faq",
};

/** Shown on the page and as FAQPage JSON-LD, so answer engines quote the same text. */
export function getFaqs(): { q: string; a: string; link?: FaqLink }[] {
  const plugin = m.home_faq_plugin_link();
  const command = "npx @inlang/cli check --project ./project.inlang";
  const locale = getLocale();
  return [
    { q: m.home_faq_q1(), a: m.home_faq_a1() },
    { q: m.home_faq_q2(), a: m.home_faq_a2() },
    {
      q: m.home_faq_q3(),
      a: m.home_faq_a3({ command }),
      link: {
        text: command,
        href: withLocalePrefix("/m/2qj2w8pu/app-inlang-cli", locale) + "#check",
      },
    },
    { q: m.home_faq_q4(), a: m.home_faq_a4(), link: GT_FAQ_LINK },
    { q: m.home_faq_q5(), a: m.home_faq_a5() },
    { q: m.home_faq_q6(), a: m.home_faq_a6(), link: GT_FAQ_LINK },
    {
      q: m.home_faq_q7(),
      a: m.home_faq_a7({ plugin }),
      link: { text: plugin, href: withLocalePrefix("/c/plugins", locale) },
    },
    { q: m.home_faq_q8(), a: m.home_faq_a8(), link: GT_FAQ_LINK },
    { q: m.home_faq_q9(), a: m.home_faq_a9(), link: GT_FAQ_LINK },
  ];
}

/** Links the first occurrence of `link.text` in the answer; plain text if it isn't there. */
function renderAnswer(answer: string, link?: FaqLink): ReactNode {
  const index = link ? answer.indexOf(link.text) : -1;
  if (!link || index === -1) return answer;
  return (
    <>
      {answer.slice(0, index)}
      <a
        href={link.href}
        className="text-brand underline underline-offset-2 hover:text-brand-strong"
      >
        {link.text}
      </a>
      {answer.slice(index + link.text.length)}
    </>
  );
}

export function Faq() {
  const faqs = getFaqs();
  return (
    <Section id="faq">
      <div className="lg:grid lg:grid-cols-[1fr_2fr]">
        <div className="gutter pt-10 pb-4 md:pt-14">
          <div className="lg:sticky lg:top-[100px]">
            <SectionHeading>{m.home_faq_heading()}</SectionHeading>
          </div>
        </div>
        <dl className="divide-y divide-line lg:border-l lg:border-line">
          {faqs.map((faq, index) => (
            <div key={index} className="gutter py-7 md:py-8">
              <dt className="text-[18px] leading-snug font-medium tracking-[-0.015em]">
                {faq.q}
              </dt>
              <dd className="mt-2.5 max-w-[640px] text-[16px] leading-[1.65] text-pretty wrap-anywhere text-ink-muted">
                {renderAnswer(faq.a, faq.link)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Section>
  );
}
