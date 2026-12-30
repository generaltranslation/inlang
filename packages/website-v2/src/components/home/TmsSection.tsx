import type { ReactNode } from "react";
import { ClaudeAppIcon, CodexAppIcon } from "./icons";
import { Section, SectionHeading } from "./Section";
import { m } from "../../paraglide/messages";

type Person = { initial: string; label: string; color: string };

export function TmsSection() {
  const hostedTeam: Person[] = [
    { initial: "D", label: m.home_tms_role_developer(), color: "bg-sky-200" },
    {
      initial: "T",
      label: m.home_tms_role_translator(),
      color: "bg-amber-200",
    },
    { initial: "R", label: m.home_tms_role_reviewer(), color: "bg-pink-200" },
  ];

  return (
    <Section>
      <SectionHeading>{m.home_tms_heading()}</SectionHeading>
      <p className="mt-4 max-w-[680px] text-[19px] leading-[1.6]">
        {m.home_tms_lead_1()}
      </p>
      <p className="mt-4 max-w-[680px] text-[17px] leading-[1.7] text-ink-faint">
        {m.home_tms_lead_2()}
      </p>

      <div className="mt-6 overflow-hidden rounded-[20px] border border-line bg-white">
        <div className="hidden text-[14px] font-semibold md:grid md:grid-cols-[190px_1fr_1fr]">
          <div />
          <div className="px-6 py-5 text-ink-faint">
            {m.home_tms_col_hosted()}
          </div>
          <div className="bg-panel-soft px-6 py-5 text-cyan-700">
            {m.home_tms_col_inlang()}
          </div>
        </div>

        <Row
          label={m.home_tms_row_who_label()}
          hosted={
            <>
              <div className="mb-3.5 grid max-w-[300px] grid-cols-3 gap-2">
                {hostedTeam.map((person, index) => (
                  <div key={index} className="flex flex-col gap-2">
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-full border-2 border-white text-[12px] font-bold ${person.color}`}
                    >
                      {person.initial}
                    </span>
                    <Tag>{person.label}</Tag>
                  </div>
                ))}
              </div>
              {m.home_tms_who_hosted()}
            </>
          }
          inlang={
            <>
              <div className="mb-3.5 grid max-w-[300px] grid-cols-3 gap-2">
                <div className="flex flex-col gap-2">
                  <ClaudeAppIcon size={36} />
                  <Tag>Claude Code</Tag>
                </div>
                <div className="flex flex-col gap-2">
                  <CodexAppIcon size={36} />
                  <Tag>Codex</Tag>
                </div>
                <div className="flex flex-col gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-pink-200 text-[12px] font-bold">
                    R
                  </span>
                  <Tag>{m.home_tms_role_you_review()}</Tag>
                </div>
              </div>
              {m.home_tms_who_inlang()}
            </>
          }
        />
        <Row
          label={m.home_tms_row_where_label()}
          hosted={
            <>
              <Big>{m.home_tms_where_hosted_title()}</Big>
              {m.home_tms_where_hosted_body()}
            </>
          }
          inlang={
            <>
              <Big>{m.home_tms_where_inlang_title()}</Big>
              {m.home_tms_where_inlang_body()}
            </>
          }
        />
        <Row
          label={m.home_tms_row_mistakes_label()}
          hosted={
            <>
              <Big>{m.home_tms_mistakes_hosted_title()}</Big>
              {m.home_tms_mistakes_hosted_body()}
            </>
          }
          inlang={
            <>
              <Big>
                <code className="text-[15px]">inlang check</code>{" "}
                {m.home_tms_mistakes_inlang_suffix()}
              </Big>
              {m.home_tms_mistakes_inlang_body()}
            </>
          }
        />
        <Row
          label={m.home_tms_row_review_label()}
          hosted={
            <>
              <Big>{m.home_tms_review_hosted_title()}</Big>
              {m.home_tms_review_hosted_body()}
            </>
          }
          inlang={
            <>
              <Big>{m.home_tms_review_inlang_title()}</Big>
              {m.home_tms_review_inlang_body()}
            </>
          }
        />
      </div>
    </Section>
  );
}

function Row({
  label,
  hosted,
  inlang,
}: {
  label: string;
  hosted: ReactNode;
  inlang: ReactNode;
}) {
  return (
    <div className="grid border-t border-line-soft md:grid-cols-[190px_1fr_1fr] md:border-t-0">
      <div className="px-6 pt-5 font-mono text-[11px] font-medium tracking-[0.08em] text-ink-faint uppercase md:border-t md:border-line-soft md:pt-[26px]">
        {label}
      </div>
      <div className="px-6 py-4 text-[14.5px] leading-[1.55] text-ink-faint md:border-t md:border-line-soft md:py-[22px]">
        <span className="mb-2 block text-[12px] font-semibold md:hidden">
          {m.home_tms_col_hosted()}
        </span>
        {hosted}
      </div>
      <div className="bg-panel-soft px-6 py-4 text-[14.5px] leading-[1.55] text-ink md:border-t md:border-panel-line md:py-[22px]">
        <span className="mb-2 block text-[12px] font-semibold text-cyan-700 md:hidden">
          {m.home_tms_col_inlang()}
        </span>
        {inlang}
      </div>
    </div>
  );
}

function Big({ children }: { children: ReactNode }) {
  return (
    <div className="mb-1 text-base font-semibold text-ink">{children}</div>
  );
}

function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="font-mono text-[11px] font-medium text-ink-faint">
      {children}
    </span>
  );
}
