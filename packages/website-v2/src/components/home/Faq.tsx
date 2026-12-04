import { m } from "../../paraglide/messages";

/** Shown on the page and as FAQPage JSON-LD, so answer engines quote the same text. */
export function getFaqs() {
  return [
    { q: m.home_faq_q1(), a: m.home_faq_a1() },
    { q: m.home_faq_q2(), a: m.home_faq_a2() },
    { q: m.home_faq_q3(), a: m.home_faq_a3() },
    { q: m.home_faq_q4(), a: m.home_faq_a4() },
    { q: m.home_faq_q5(), a: m.home_faq_a5() },
    { q: m.home_faq_q6(), a: m.home_faq_a6() },
    { q: m.home_faq_q7(), a: m.home_faq_a7() },
    { q: m.home_faq_q8(), a: m.home_faq_a8() },
  ];
}

export function Faq() {
  const faqs = getFaqs();
  return (
    <section className="mx-auto max-w-[760px] px-4 pt-24 sm:px-6 md:pt-[120px]">
      <h2 className="text-[32px] font-bold tracking-[-0.03em]">
        {m.home_faq_heading()}
      </h2>
      <dl className="mt-6 flex flex-col gap-6">
        {faqs.map((faq, index) => (
          <div key={index}>
            <dt className="text-[17px] font-semibold">{faq.q}</dt>
            <dd className="mt-1.5 text-[15.5px] leading-[1.7] text-ink-muted">
              {faq.a}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
