import { Section, SectionHeading } from "./Section";
import { m } from "../../paraglide/messages";

/** Explains when Paraglide JS & inlang fit best and when General Translation adds cloud capabilities. */
export function WhenToUse() {
  const useInlang = [
    m.home_when_inlang_1(),
    m.home_when_inlang_2(),
    m.home_when_inlang_3(),
  ];

  const useGeneralTranslation = [
    m.home_when_hosted_1(),
    m.home_when_hosted_2(),
    m.home_when_hosted_3(),
  ];

  return (
    <Section>
      <SectionHeading>{m.home_when_heading()}</SectionHeading>
      <div className="mt-5 flex flex-wrap gap-4">
        <Column
          title={m.home_when_inlang_title()}
          items={useInlang}
          mark="✓"
          markClass="text-cyan-700"
          className="border-panel-line bg-panel-soft"
        />
        <Column
          title={m.home_when_hosted_title()}
          items={useGeneralTranslation}
          mark="→"
          markClass="text-cyan-700"
          className="border-line bg-white"
          cta={{
            label: m.home_when_gt_link(),
            href: "https://generaltranslation.com/?utm_source=inlang&utm_medium=website&utm_content=home-when-to-use",
          }}
        />
      </div>
    </Section>
  );
}

function Column({
  title,
  items,
  mark,
  markClass,
  className,
  cta,
}: {
  title: string;
  items: string[];
  mark: string;
  markClass: string;
  className: string;
  cta?: { label: string; href: string };
}) {
  return (
    <div
      className={`flex min-w-0 flex-[1_1_420px] flex-col gap-4 rounded-[20px] border px-[30px] py-7 ${className}`}
    >
      <h3 className="text-[20px] font-bold tracking-[-0.015em]">{title}</h3>
      <ul className="flex flex-col gap-3 text-[15.5px] leading-[1.55] text-ink-secondary">
        {items.map((item, index) => (
          <li key={index} className="flex items-baseline gap-2.5">
            <span aria-hidden="true" className={`font-bold ${markClass}`}>
              {mark}
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
      {cta && (
        <div className="mt-auto pt-2">
          <a
            href={cta.href}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-cyan-800 underline underline-offset-2 hover:text-cyan-900"
          >
            {cta.label} →
          </a>
        </div>
      )}
    </div>
  );
}
