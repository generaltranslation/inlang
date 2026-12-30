import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  AndroidIcon,
  AppleIcon,
  BirdIcon,
  I18nextIcon,
  JsonIcon,
} from "./icons";
import { MonoLabel, Section, SectionHeading, SectionLead } from "./Section";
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
      width={44}
      height={44}
      className="h-11 w-11 shrink-0 rounded-[10px] object-contain"
    />
  );
}

/** File format plugins, shown as pills. */
export function PluginsSection() {
  return (
    <Section id="plugins">
      <SectionHeading>{m.home_plugins_heading()}</SectionHeading>
      <SectionLead>{m.home_plugins_lead()}</SectionLead>
      <ul className="mt-6 flex flex-wrap gap-2.5">
        {formats.map((format) => (
          <li
            key={format.label}
            className="flex items-center gap-2 rounded-full border border-line bg-white px-3.5 py-2 text-[14px] font-medium"
          >
            {format.icon}
            {format.label}
          </li>
        ))}
        <li>
          <Link
            to="/c/plugins"
            className="flex items-center rounded-full border border-dashed border-panel-wire px-3.5 py-2 text-[14px] font-medium text-brand-strong hover:bg-panel-soft"
          >
            {m.home_plugins_your_format()}
          </Link>
        </li>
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
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-teal-600">
          <BirdIcon size={22} color="#ffffff" />
        </span>
      ),
    },
    {
      tag: m.home_ecosystem_sdk_tag(),
      name: "SDK",
      body: m.home_ecosystem_sdk_body(),
      href: "/docs/getting-started",
      icon: (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-panel font-mono text-[15px] font-semibold text-brand-strong">
          {"{ }"}
        </span>
      ),
    },
  ];

  return (
    <Section id="ecosystem">
      <SectionHeading>{m.home_ecosystem_heading()}</SectionHeading>
      <SectionLead>{m.home_ecosystem_lead()}</SectionLead>

      {/* Featured Paraglide JS card */}
      <div className="mt-6 rounded-[20px] border border-panel-line bg-panel-soft p-6 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <img
            src="/images/home/paraglide.png"
            alt=""
            width={56}
            height={56}
            className="h-14 w-14 shrink-0 rounded-2xl border border-panel-line bg-white p-2 object-contain"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <MonoLabel className="text-brand">
              {m.home_ecosystem_paraglide_tag()}
            </MonoLabel>
            <h3 className="text-[24px] font-bold tracking-[-0.02em] text-ink">
              Paraglide JS
            </h3>
            <p className="max-w-[740px] text-[15.5px] leading-[1.65] text-ink-secondary">
              {m.home_ecosystem_paraglide_body()}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <a
                href="https://paraglidejs.com"
                className="rounded-[10px] bg-brand px-5 py-2.5 text-[14.5px] font-semibold text-paper transition-colors hover:bg-brand-strong"
              >
                {m.home_ecosystem_paraglide_cta()} →
              </a>
              <a
                href="https://paraglidejs.com/sveltekit"
                className="rounded-[10px] border border-panel-line bg-white px-4 py-2.5 text-[14px] font-semibold text-brand-strong transition-colors hover:border-brand/40"
              >
                {m.home_hero_sveltekit_guide()} →
              </a>
              <a
                href="https://paraglidejs.com/tanstack-start"
                className="rounded-[10px] border border-panel-line bg-white px-4 py-2.5 text-[14px] font-semibold text-brand-strong transition-colors hover:border-brand/40"
              >
                {m.home_hero_tanstack_guide()} →
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Other inlang tools */}
      <MonoLabel className="mt-8 block text-ink-faint">
        {m.home_ecosystem_other_tools_label()}
      </MonoLabel>
      <ul className="mt-3 grid gap-4 md:grid-cols-2">
        {otherTools.map((tool) => (
          <li key={tool.name}>
            <ToolCard tool={tool} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

function ToolCard({ tool }: { tool: Tool }) {
  const cardClass =
    "flex h-full items-start gap-4 rounded-2xl border border-line bg-white p-5 transition-colors hover:border-ink-faint";
  const content = (
    <>
      {tool.icon}
      <span className="flex min-w-0 flex-col gap-1">
        <MonoLabel className="text-ink-faint">{tool.tag}</MonoLabel>
        <span className="text-[17px] font-semibold tracking-[-0.015em]">
          {tool.name}
        </span>
        <span className="text-[14px] leading-[1.6] text-ink-muted">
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
