import type { ReactNode } from "react";
import {
  CheckCircleIcon,
  ClaudeAppIcon,
  CodexAppIcon,
  GeneralTranslationIcon,
  PullRequestIcon,
  TranslateIcon,
  WrenchIcon,
} from "./icons";
import { Proof } from "./Proof";
import { MonoLabel } from "./Section";
import { m } from "../../paraglide/messages";

export function HeroHeading({ text }: { text: string }) {
  const product = m.home_hero_tool_paraglide();
  const start = text.indexOf(product);
  return (
    <h1 className="max-w-[780px] text-[40px] leading-[1.04] font-bold tracking-[-0.04em] text-balance sm:text-[56px] md:text-[60px]">
      {start < 0 ? (
        text
      ) : (
        <>
          {text.slice(0, start)}
          <span className="text-brand">{product}</span>
          {text.slice(start + product.length)}
        </>
      )}
    </h1>
  );
}

export function Hero({ stars }: { stars: string }) {
  return (
    <section className="mx-auto max-w-[1120px] px-4 pt-12 sm:px-6 md:pt-16">
      <a
        href="https://generaltranslation.com/?utm_source=inlang&utm_medium=website&utm_content=home-hero"
        target="_blank"
        rel="noreferrer"
        className="mb-5 inline-flex items-center gap-2 rounded-full border border-panel-line bg-panel-soft px-3.5 py-1.5 text-[13px] font-medium text-brand-strong transition-colors hover:border-brand/30 hover:bg-panel"
      >
        <GeneralTranslationIcon size={16} />
        <span>General Translation</span>
        <span aria-hidden="true">→</span>
      </a>
      <HeroHeading text={m.home_hero_heading()} />
      <p className="mt-5 max-w-[680px] text-[18px] leading-[1.6] text-ink-muted">
        {m.home_hero_body()}
      </p>
      <div className="mt-7 flex flex-wrap items-center gap-3.5">
        <a
          href="https://paraglidejs.com"
          className="inline-flex items-center gap-2 rounded-[10px] bg-brand px-5 py-3 text-[15px] font-semibold text-paper transition-colors hover:bg-brand-strong"
        >
          <img
            src="/images/home/paraglide.png"
            alt=""
            width={20}
            height={20}
            className="h-6 w-6 rounded-md bg-white p-0.5 object-contain"
          />
          {m.home_hero_get_started()}
        </a>
        <a
          href="https://github.com/generaltranslation/inlang"
          target="_blank"
          rel="noreferrer"
          className="rounded-[10px] border border-slate-300 bg-white px-5 py-[11px] text-[15px] font-semibold transition-colors hover:border-ink-faint"
        >
          {m.home_hero_star_github()}{" "}
          <span className="font-medium text-ink-faint">{stars}</span>
        </a>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3 text-[14px]">
        <a
          href="https://paraglidejs.com/sveltekit"
          className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-3.5 py-2 font-medium text-ink transition-colors hover:border-brand/40 hover:bg-panel-soft"
        >
          <span className="font-semibold text-brand-strong">
            {m.home_hero_sveltekit_guide()} →
          </span>
          <span className="text-ink-faint">{m.home_hero_sveltekit_note()}</span>
        </a>
        <a
          href="https://paraglidejs.com/tanstack-start"
          className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-3.5 py-2 font-medium text-ink transition-colors hover:border-brand/40 hover:bg-panel-soft"
        >
          <span className="font-semibold text-brand-strong">
            {m.home_hero_tanstack_guide()} →
          </span>
          <span className="text-ink-faint">{m.home_hero_tanstack_note()}</span>
        </a>
      </div>
      <Proof />
      <HeroDiagram />
    </section>
  );
}

function HeroDiagram() {
  const leftTools = [
    { role: m.home_hero_role_translators(), name: m.home_hero_tool_fink() },
    { role: m.home_hero_role_developers(), name: m.home_hero_tool_sherlock() },
    { role: m.home_hero_role_designers(), name: m.home_hero_tool_parrot() },
  ];

  const rightTools = [
    {
      role: m.home_hero_role_your_app(),
      name: m.home_hero_tool_paraglide(),
      featured: true,
      href: "https://paraglidejs.com",
    },
    { role: m.home_hero_role_ci(), name: m.home_hero_tool_cli() },
    {
      role: m.home_hero_role_custom_tools(),
      name: m.home_hero_tool_build_own(),
      dashed: true,
    },
  ];

  const badges = [
    m.home_hero_badge_open_source(),
    m.home_hero_badge_nothing_to_host(),
    m.home_hero_badge_no_account(),
  ];

  return (
    <div className="mt-9 rounded-[22px] bg-linear-to-br from-amber-50 to-panel px-5 pt-10 pb-8 sm:px-10 md:px-12 md:pt-14 md:pb-10">
      <div className="mx-auto max-w-[920px]">
        <AgentCard />
        <div className="mx-auto h-9 w-0 border-l-2 border-ink" />
        <div className="flex flex-col gap-4 md:flex-row md:items-stretch md:gap-0">
          <div className="flex flex-col gap-4 md:flex-1 md:justify-between md:gap-[18px]">
            {leftTools.map((tool, index) => (
              <div key={index} className="flex items-center">
                <ToolChip {...tool} />
                <Wire />
              </div>
            ))}
          </div>
          <RepoBox />
          <div className="flex flex-col gap-4 md:flex-1 md:justify-between md:gap-[18px]">
            {rightTools.map((tool, index) => (
              <div key={index} className="flex items-center">
                <Wire dashed={tool.dashed} />
                <ToolChip {...tool} />
              </div>
            ))}
          </div>
        </div>
        <ul className="mt-7 flex flex-wrap justify-center gap-x-7 gap-y-2">
          {badges.map((badge, index) => (
            <li
              key={index}
              className="flex items-center gap-2 text-[14px] text-ink-secondary"
            >
              <span
                aria-hidden="true"
                className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-ink text-[10px] text-paper"
              >
                ✓
              </span>
              {badge}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function AgentCard() {
  const agentSteps = [
    {
      icon: <TranslateIcon color="var(--color-brand-gold)" />,
      label: m.home_hero_step_translate(),
    },
    {
      icon: <CheckCircleIcon color="var(--color-brand-gold)" />,
      label: m.home_hero_step_check(),
    },
    {
      icon: <WrenchIcon color="var(--color-brand-gold)" />,
      label: m.home_hero_step_fix(),
    },
    {
      icon: <PullRequestIcon color="var(--color-brand-gold)" />,
      label: m.home_hero_step_pr(),
    },
  ];

  return (
    <div className="mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-x-[18px] gap-y-3 rounded-2xl bg-ink px-4 py-3.5 text-paper sm:flex-nowrap sm:pr-[22px]">
      <div className="flex gap-1.5">
        <ClaudeAppIcon size={32} />
        <CodexAppIcon size={32} />
      </div>
      <div
        aria-hidden="true"
        className="hidden w-px self-stretch bg-slate-700 sm:block"
      />
      <ul className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1">
        {agentSteps.map((step, index) => (
          <li key={index} className="flex items-center gap-3.5">
            {index > 0 && (
              <span
                aria-hidden="true"
                className="hidden text-slate-500 sm:inline"
              >
                ·
              </span>
            )}
            <span className="flex items-center gap-[7px] text-[16.5px] font-semibold tracking-[-0.01em] whitespace-nowrap">
              {step.icon}
              {step.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ToolChip({
  role,
  name,
  dashed,
  featured,
  href,
}: {
  role: string;
  name: ReactNode;
  dashed?: boolean;
  featured?: boolean;
  href?: string;
}) {
  const classes = `min-w-0 flex-1 rounded-xl px-4 py-3 ${
    dashed
      ? "border-[1.5px] border-dashed border-panel-wire"
      : featured
        ? "border-[1.5px] border-brand-bright bg-white shadow-md shadow-brand/10 transition-colors hover:bg-panel-soft"
        : "bg-white shadow-[0_1px_2px_rgba(21,23,27,0.06)]"
  }`;
  const inner = (
    <>
      <MonoLabel className="block text-brand-strong">{role}</MonoLabel>
      <span className="flex items-center gap-1.5 text-[15px] font-semibold">
        {featured && (
          <img
            src="/images/home/paraglide.png"
            alt=""
            width={18}
            height={18}
            className="h-[18px] w-[18px] object-contain"
          />
        )}
        {name}
      </span>
    </>
  );
  if (href) {
    return (
      <a href={href} className={classes}>
        {inner}
      </a>
    );
  }
  return <div className={classes}>{inner}</div>;
}

function Wire({ dashed }: { dashed?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`hidden h-0 w-14 shrink-0 border-t-[1.5px] border-panel-wire md:block ${
        dashed ? "border-dashed" : ""
      }`}
    />
  );
}

function RepoBox() {
  return (
    <div className="order-first flex min-w-[220px] flex-col items-center gap-3 rounded-2xl border-[1.5px] border-ink bg-white px-7 py-6 md:order-none md:justify-center">
      <span className="font-mono text-[12px] font-semibold text-brand">
        {m.home_hero_repo_label()}
      </span>
      <div
        aria-hidden="true"
        className="h-20 w-16 rounded-md border-[1.5px] border-ink bg-panel"
        style={{
          clipPath:
            "polygon(0 0, calc(100% - 18px) 0, 100% 18px, 100% 100%, 0 100%)",
        }}
      />
      <span className="font-mono text-[15px] font-semibold">
        project.inlang
      </span>
      <span className="text-[12.5px] text-ink-faint">
        {m.home_hero_repo_sublabel()}
      </span>
    </div>
  );
}
