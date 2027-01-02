import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  AndroidIcon,
  AppleIcon,
  BirdIcon,
  I18nextIcon,
  JsonIcon,
} from "./icons";
import { Section, SectionHead } from "./Section";
import { Arrow, button } from "../buttons";
import { m } from "../../paraglide/messages";

const formats: Array<{ label: string; icon?: ReactNode }> = [
  { label: "i18next", icon: <I18nextIcon /> },
  { label: "next-intl" },
  { label: "ICU MessageFormat" },
  { label: "Apple .strings, .xcstrings", icon: <AppleIcon /> },
  { label: "Android XML", icon: <AndroidIcon /> },
  { label: "JSON", icon: <JsonIcon /> },
];

type Tool = {
  tag: string;
  name: string;
  body: string;
  href: string;
  external?: boolean;
  icon: ReactNode;
};

function ToolImage({ src }: { src: string }) {
  return (
    <img
      src={src}
      alt=""
      width={40}
      height={40}
      className="h-10 w-10 shrink-0 rounded-md object-contain"
    />
  );
}

/** File format plugins. */
export function PluginsSection() {
  return (
    <Section id="plugins">
      <SectionHead
        title={m.home_plugins_heading()}
        lead={m.home_plugins_lead()}
        action={
          <Link to="/c/plugins" className={button.secondary}>
            {m.home_plugins_your_format()}
            <Arrow />
          </Link>
        }
      />
      <ul className="cells grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
        {formats.map((format) => (
          <li
            key={format.label}
            className="gutter flex h-[76px] items-center gap-3 text-[16px] font-medium md:h-[92px]"
          >
            <span className="flex w-5 justify-center">
              {format.icon ?? (
                <span
                  aria-hidden="true"
                  className="font-mono text-[14px] text-brand"
                >
                  {"{}"}
                </span>
              )}
            </span>
            {format.label}
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Paraglide JS featured first, followed by the rest of the inlang ecosystem. */
export function EcosystemSection() {
  const otherTools: Tool[] = [
    {
      tag: m.home_ecosystem_cli_tag(),
      name: "inlang CLI",
      body: m.home_ecosystem_cli_body(),
      href: "/m/2qj2w8pu/app-inlang-cli",
      icon: <ToolImage src="/images/home/cli.png" />,
    },
    {
      tag: m.home_ecosystem_fink_tag(),
      name: "Fink",
      body: m.home_ecosystem_fink_body(),
      href: "https://fink.inlang.com",
      external: true,
      icon: <ToolImage src="/images/home/fink.png" />,
    },
    {
      tag: m.home_ecosystem_sherlock_tag(),
      name: "Sherlock",
      body: m.home_ecosystem_sherlock_body(),
      href: "/m/r7kp499g/app-inlang-ideExtension",
      icon: <ToolImage src="/images/home/sherlock.png" />,
    },
    {
      tag: m.home_ecosystem_parrot_tag(),
      name: "Parrot",
      body: m.home_ecosystem_parrot_body(),
      href: "https://www.figma.com/community/plugin/1205803482754362456/parrot-localization-language-translation-no-lorem-ipsum-translator-i18n-l10n-html-global",
      external: true,
      icon: (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-teal-600">
          <BirdIcon size={20} color="#ffffff" />
        </span>
      ),
    },
    {
      tag: m.home_ecosystem_sdk_tag(),
      name: "SDK",
      body: m.home_ecosystem_sdk_body(),
      href: "/docs/getting-started",
      icon: (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-panel font-mono text-[14px] font-semibold text-brand-strong">
          {"{ }"}
        </span>
      ),
    },
  ];

  return (
    <Section id="ecosystem">
      <SectionHead
        title={m.home_ecosystem_heading()}
        lead={m.home_ecosystem_lead()}
      />

      <div className="grid grid-cols-1 border-b border-line lg:grid-cols-2">
        <div className="gutter py-10 md:py-12">
          <div className="flex items-center gap-4">
            <ToolImage src="/images/home/paraglide.png" />
            <div>
              <h3 className="text-[24px] leading-tight font-medium tracking-[-0.03em]">
                Paraglide JS
              </h3>
              <p className="text-[14px] text-ink-muted">
                {m.home_ecosystem_paraglide_tag()}
              </p>
            </div>
          </div>
          <p className="mt-6 max-w-[520px] text-[16px] leading-[1.65] text-pretty text-ink-secondary">
            {m.home_ecosystem_paraglide_body()}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <a href="https://paraglidejs.com" className={button.primary}>
              {m.home_ecosystem_paraglide_cta()}
              <Arrow />
            </a>
            <a
              href="https://paraglidejs.com/sveltekit"
              className="py-2 text-[15px] font-medium text-brand underline-offset-4 hover:underline"
            >
              {m.home_hero_sveltekit_guide()}
            </a>
            <a
              href="https://paraglidejs.com/tanstack-start"
              className="py-2 text-[15px] font-medium text-brand underline-offset-4 hover:underline"
            >
              {m.home_hero_tanstack_guide()}
            </a>
          </div>
        </div>
        <CompileExample />
      </div>

      <h3 className="gutter border-b border-line py-5 text-[16px] font-medium">
        {m.home_ecosystem_other_tools_label()}
      </h3>
      <ul className="cells md:grid-cols-6">
        {otherTools.map((tool, index) => (
          <li
            key={tool.name}
            className={index < 2 ? "md:col-span-3" : "md:col-span-2"}
          >
            <ToolCard tool={tool} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** A message file above the typed call that Paraglide JS compiles it into. */
function CompileExample() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col justify-center border-t border-line bg-panel-soft px-5 py-10 font-mono text-[13px] leading-[1.75] sm:px-10 sm:text-[14px] lg:border-t-0 lg:border-l"
    >
      <div className="rounded-md border border-line bg-paper">
        <p className="border-b border-line px-4 py-2 text-[12.5px] text-ink-faint">
          messages/en.json
        </p>
        <pre className="overflow-x-auto px-4 py-3">
          <code>
            {"{ "}
            <span className="text-brand">&quot;greeting&quot;</span>
            {': "Hello, {name}!" }'}
          </code>
        </pre>
      </div>
      <div className="mx-auto h-8 w-px bg-panel-wire" />
      <div className="rounded-md bg-ink text-paper">
        <p className="border-b border-white/15 px-4 py-2 text-[12.5px] text-white/65">
          app.ts
        </p>
        <pre className="overflow-x-auto px-4 py-3">
          <code>
            {"m."}
            <span className="text-brand-gold">greeting</span>
            {'({ name: "Ada" });\n'}
            <span className="text-white/65">{"// Hello, Ada!"}</span>
          </code>
        </pre>
      </div>
    </div>
  );
}

function ToolCard({ tool }: { tool: Tool }) {
  const cardClass =
    "gutter group flex h-full gap-4 py-7 transition-colors hover:bg-panel-soft md:py-8";
  const content = (
    <>
      {tool.icon}
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-3">
          <span className="text-[17px] leading-tight font-medium tracking-[-0.015em]">
            {tool.name}
          </span>
          <Arrow className="text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-brand" />
        </span>
        <span className="block text-[14px] text-ink-faint">{tool.tag}</span>
        <span className="mt-2.5 block text-[15px] leading-[1.55] text-pretty text-ink-muted">
          {tool.body}
        </span>
      </span>
    </>
  );

  if (tool.external) {
    return (
      <a href={tool.href} className={cardClass}>
        {content}
      </a>
    );
  }

  return (
    <Link to={tool.href} className={cardClass}>
      {content}
    </Link>
  );
}
