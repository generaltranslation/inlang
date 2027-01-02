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
import { Arrow, button } from "../buttons";
import { DitherCanvas } from "../dither/DitherCanvas";
import { paragliderScene, windScene } from "../dither/scenes";
import { m } from "../../paraglide/messages";

export function HeroHeading({ text }: { text: string }) {
  const product = m.home_hero_tool_paraglide();
  const start = text.indexOf(product);
  return (
    <h1 className="text-[42px] leading-[1.02] font-medium tracking-[-0.05em] text-balance sm:text-[56px] lg:max-xl:max-w-[460px] xl:max-w-[560px] xl:text-[68px]">
      {start < 0 ? (
        text
      ) : (
        <>
          {text.slice(0, start)}
          <span className="whitespace-nowrap text-brand">{product}</span>
          {text.slice(start + product.length)}
        </>
      )}
    </h1>
  );
}

export function Hero({ stars }: { stars: string }) {
  const guides = [
    {
      href: "https://paraglidejs.com/sveltekit",
      label: m.home_hero_sveltekit_guide(),
      note: m.home_hero_sveltekit_note(),
    },
    {
      href: "https://paraglidejs.com/tanstack-start",
      label: m.home_hero_tanstack_guide(),
      note: m.home_hero_tanstack_note(),
    },
  ];

  return (
    <section>
      <div className="relative">
        {/* Below the copy on phones, behind it on wide screens. */}
        <div className="page relative z-10 pt-12 pb-8 md:pt-16 lg:pb-16">
          <a
            href="https://generaltranslation.com/?utm_source=inlang&utm_medium=website&utm_content=home-hero"
            target="_blank"
            rel="noreferrer"
            className="group mb-6 inline-flex items-center gap-2 rounded-md border border-panel-line bg-panel-soft px-3 py-1.5 text-[13px] font-medium text-brand-strong transition-colors hover:bg-panel"
          >
            <GeneralTranslationIcon size={16} />
            General Translation
            <Arrow className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </a>
          <HeroHeading text={m.home_hero_heading()} />
          <p className="mt-6 max-w-[500px] text-[18px] lg:max-xl:max-w-[440px] leading-[1.6] text-pretty text-ink-muted">
            {m.home_hero_body()}
          </p>
          {/* One grid, so both rows of buttons end at the same edges. */}
          <div className="mt-8 grid gap-3 sm:w-fit sm:grid-cols-[auto_auto] lg:max-w-[560px]">
            <a
              href="https://paraglidejs.com"
              className={`${button.primary} whitespace-nowrap`}
            >
              <img
                src="/images/home/paraglide.png"
                alt=""
                width={24}
                height={24}
                className="h-6 w-6 rounded-md bg-white object-contain p-0.5"
              />
              {m.home_hero_get_started()}
            </a>
            <a
              href="https://github.com/generaltranslation/inlang"
              target="_blank"
              rel="noreferrer"
              className={`${button.secondary} py-1.5 leading-snug`}
            >
              {m.home_hero_star_github()}{" "}
              <span className="text-ink-faint tabular-nums">{stars}</span>
            </a>
            <ul className="contents">
              {guides.map((guide) => (
                <li key={guide.href}>
                  <a
                    href={guide.href}
                    className="block h-full rounded-md border border-line-strong bg-paper px-4 py-2 text-[14px] leading-[1.45] transition-colors hover:border-brand hover:bg-panel-soft"
                  >
                    <span className="flex items-center justify-between gap-1.5 font-medium text-brand-strong">
                      {guide.label}
                      <Arrow className="h-3.5 w-3.5" />
                    </span>
                    <span className="block text-[13px] text-ink-muted">
                      {guide.note}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="relative h-[320px] sm:h-[400px] lg:absolute lg:inset-0 lg:h-auto">
          <DitherCanvas scene={paragliderScene} animate />
        </div>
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
    <div className="page py-14 md:py-20">
      <div className="panel relative px-4 py-10 sm:px-8 md:py-16">
        <DitherCanvas scene={windScene} />
        <div className="panel relative mx-auto max-w-[940px] bg-paper p-4 sm:p-8 md:p-10">
          <AgentBar />
          <div
            aria-hidden="true"
            className="mx-auto h-8 w-px bg-panel-wire md:h-10"
          />
          <div className="grid gap-3 md:grid-cols-[1fr_230px_1fr] md:gap-0">
            <ToolColumn tools={leftTools} side="left" />
            <RepoBox />
            <ToolColumn tools={rightTools} side="right" />
          </div>
        </div>
      </div>
      <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-2.5 md:justify-center">
        {badges.map((badge, index) => (
          <li
            key={index}
            className="flex items-center gap-2 text-[15px] text-ink-secondary"
          >
            <span className="text-brand">
              <CheckCircleIcon size={17} />
            </span>
            {badge}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What a coding agent does with the project, in order. */
function AgentBar() {
  const steps = [
    { Icon: TranslateIcon, label: m.home_hero_step_translate() },
    { Icon: CheckCircleIcon, label: m.home_hero_step_check() },
    { Icon: WrenchIcon, label: m.home_hero_step_fix() },
    { Icon: PullRequestIcon, label: m.home_hero_step_pr() },
  ];

  return (
    <div className="mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-x-5 gap-y-3 rounded-md bg-ink px-5 py-3.5 text-paper">
      <div className="flex gap-1.5">
        <ClaudeAppIcon size={28} />
        <CodexAppIcon size={28} />
      </div>
      <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
        {steps.map(({ Icon, label }, index) => (
          <li
            key={index}
            className="flex items-center gap-2 text-[15px] font-medium whitespace-nowrap"
          >
            <Icon color="var(--color-brand-gold)" size={16} />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}

type DiagramTool = {
  role: string;
  name: ReactNode;
  dashed?: boolean;
  href?: string;
};

function ToolColumn({
  tools,
  side,
}: {
  tools: DiagramTool[];
  side: "left" | "right";
}) {
  return (
    <ul className="flex flex-col gap-3 md:gap-4">
      {tools.map((tool, index) => (
        <li
          key={index}
          className={`flex flex-1 items-center ${side === "right" ? "md:flex-row-reverse" : ""}`}
        >
          <ToolChip {...tool} />
          <span
            aria-hidden="true"
            className={`hidden w-10 shrink-0 border-t border-panel-wire md:block ${
              tool.dashed ? "border-dashed" : ""
            }`}
          />
        </li>
      ))}
    </ul>
  );
}

function ToolChip({ role, name, dashed, href }: DiagramTool) {
  const inner = (
    <>
      <span className="block text-[13px] text-ink-muted">{role}</span>
      <span className="mt-0.5 flex items-center gap-1.5 text-[15px] font-medium">
        {href && (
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
  const shape = "block min-w-0 flex-1 rounded-md border px-4 py-3";
  if (href) {
    return (
      <a
        href={href}
        className={`${shape} border-brand-bright bg-panel-soft transition-colors hover:bg-panel`}
      >
        {inner}
      </a>
    );
  }
  return (
    <div
      className={`${shape} ${dashed ? "border-dashed border-panel-wire" : "border-line-strong bg-paper"}`}
    >
      {inner}
    </div>
  );
}

function RepoBox() {
  return (
    <div className="order-first flex flex-col items-center justify-center gap-1 rounded-md border border-ink bg-paper px-6 py-6 text-center md:order-none">
      <span className="text-[13px] text-ink-muted">
        {m.home_hero_repo_label()}
      </span>
      <svg
        width="56"
        height="68"
        viewBox="0 0 56 68"
        aria-hidden="true"
        className="my-3"
      >
        <path
          d="M6.5.5h31l18 18v43a6 6 0 0 1-6 6h-43a6 6 0 0 1-6-6v-55a6 6 0 0 1 6-6Z"
          fill="var(--color-panel)"
          stroke="var(--color-ink)"
        />
        <path
          d="M37.5.5v12a6 6 0 0 0 6 6h12"
          fill="var(--color-brand-gold)"
          stroke="var(--color-ink)"
        />
        <path
          d="M12 32h26M12 41h32M12 50h19"
          stroke="var(--color-brand-bright)"
          strokeWidth="3"
        />
      </svg>
      <span className="font-mono text-[15px] font-semibold">
        project.inlang
      </span>
      <span className="text-[13px] text-ink-muted">
        {m.home_hero_repo_sublabel()}
      </span>
    </div>
  );
}
