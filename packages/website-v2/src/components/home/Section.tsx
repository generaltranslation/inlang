import type { ReactNode } from "react";

/** A band between the page rails, set off from the one above by a hatch. */
export function Section({
  children,
  id,
}: {
  children: ReactNode;
  id?: string;
}) {
  return (
    <>
      <div aria-hidden="true" className="hatch" />
      <section id={id} className="scroll-mt-[61px]">
        {children}
      </section>
    </>
  );
}

/** Section title and lead, with an optional control on the right. */
export function SectionHead({
  title,
  lead,
  action,
}: {
  title: ReactNode;
  lead?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="gutter flex flex-wrap items-end justify-between gap-x-10 gap-y-6 border-b border-line py-10 md:py-14">
      <div>
        <SectionHeading>{title}</SectionHeading>
        {lead && <SectionLead>{lead}</SectionLead>}
      </div>
      {action}
    </div>
  );
}

export function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="max-w-[680px] text-[32px] leading-[1.1] font-medium tracking-[-0.04em] text-balance md:text-[44px]">
      {children}
    </h2>
  );
}

export function SectionLead({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 max-w-[660px] text-[17px] leading-[1.6] text-pretty text-ink-muted">
      {children}
    </p>
  );
}
