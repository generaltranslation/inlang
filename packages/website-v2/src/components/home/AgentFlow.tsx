import type { ReactNode } from "react";
import { ClaudeAppIcon, CodexAppIcon } from "./icons";
import { Section, SectionHead } from "./Section";
import { m } from "../../paraglide/messages";

/** Shows how an agent adds a language: ask, translate, check, review. */
export function AgentFlow() {
  return (
    <Section>
      <SectionHead title={m.home_agent_heading()} lead={m.home_agent_lead()} />
      <ol className="panel cells sm:grid-cols-2 lg:grid-cols-4">
        <Step
          number={1}
          label={m.home_agent_step_1_label()}
          caption={m.home_agent_step_1_caption()}
        >
          <div className="flex w-full flex-col gap-4 rounded-md bg-ink p-4 text-paper">
            <div className="flex gap-1.5">
              <ClaudeAppIcon size={24} />
              <CodexAppIcon size={24} />
            </div>
            <div className="font-mono text-[14px]">
              <span className="text-brand-gold">›</span>{" "}
              {m.home_agent_step_1_prompt()}
            </div>
          </div>
        </Step>
        <Step
          number={2}
          label={m.home_agent_step_2_label()}
          caption={m.home_agent_step_2_caption()}
        >
          <dl className="w-full divide-y divide-line rounded-md border border-line bg-paper font-mono text-[12.5px] leading-[1.7]">
            <div className="px-3 py-2">
              <dt className="text-ink-faint">messages/en.json</dt>
              <dd lang="en">{"Hello, {name}!"}</dd>
            </div>
            <div className="px-3 py-2">
              <dt className="text-ink-faint">messages/de.json</dt>
              <dd lang="de">Hallo!</dd>
            </div>
          </dl>
        </Step>
        <Step
          number={3}
          label={m.home_agent_step_3_label()}
          caption={m.home_agent_step_3_caption({ placeholder: "{name}" })}
        >
          <div className="w-full divide-y divide-line rounded-md border border-line bg-paper font-mono text-[12.5px]">
            <p className="px-3 py-2.5 text-[#b91c1c]">
              {m.home_agent_step_3_missing({ placeholder: "{name}" })}
            </p>
            <p className="flex items-center gap-2 px-3 py-2.5">
              <ClaudeAppIcon size={18} />
              <span lang="de">{"Hallo, {name}!"}</span>
            </p>
            <p className="px-3 py-2.5 text-[#166534]">
              {m.home_agent_step_3_passes()}
            </p>
          </div>
        </Step>
        <Step
          number={4}
          label={m.home_agent_step_4_label()}
          caption={m.home_agent_step_4_caption()}
        >
          <div className="w-full divide-y divide-line rounded-md border border-line bg-paper text-[13px]">
            <div className="flex items-center gap-2 px-3 py-2.5">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-[#16a34a]"
              />
              <span className="font-medium">
                {m.home_agent_step_4_pr_title()}
              </span>
              <span className="font-mono text-[12px] text-ink-faint">#142</span>
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2.5">
              <code className="text-[12.5px]">inlang check</code>
              <span className="text-[#166534]">
                ✓ {m.home_agent_step_4_passed()}
              </span>
            </div>
            <div className="flex items-center justify-between px-3 py-2">
              <span className="font-mono text-[12.5px]">
                <span className="text-[#166534]">+412</span>{" "}
                <span className="text-[#b91c1c]">−3</span>
              </span>
              <span className="rounded-md bg-ink px-2.5 py-1 text-[12.5px] font-medium text-paper">
                {m.home_agent_step_4_merge()}
              </span>
            </div>
          </div>
        </Step>
      </ol>
    </Section>
  );
}

function Step({
  number,
  label,
  caption,
  children,
}: {
  number: number;
  label: string;
  caption: string;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-col">
      <div className="flex min-h-[200px] items-center bg-panel-soft p-5 md:min-h-[228px] md:p-6">
        {children}
      </div>
      <div className="flex-1 border-t border-line p-5 md:p-6">
        <h3 className="flex items-baseline gap-2.5 text-[17px] font-medium tracking-[-0.01em]">
          <span className="text-brand tabular-nums">{number}</span>
          {label}
        </h3>
        <p className="mt-2 text-[15px] leading-[1.55] text-pretty text-ink-muted">
          {caption}
        </p>
      </div>
    </li>
  );
}
