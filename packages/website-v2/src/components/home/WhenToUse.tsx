import { Section, SectionHeading } from "./Section";
import { m } from "../../paraglide/messages";

/** Says plainly when inlang fits and when a hosted TMS is the better choice. */
export function WhenToUse() {
  const useInlang = [
    m.home_when_inlang_1(),
    m.home_when_inlang_2(),
    m.home_when_inlang_3(),
  ];

  const useHostedTms = [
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
          items={useHostedTms}
          mark="→"
          markClass="text-amber-700"
          className="border-line bg-white"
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
}: {
  title: string;
  items: string[];
  mark: string;
  markClass: string;
  className: string;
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
    </div>
  );
}
