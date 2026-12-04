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
            className="flex items-center rounded-full border border-dashed border-[#7fa9b1] px-3.5 py-2 text-[14px] font-medium text-[#3d6670] hover:bg-panel-soft"
          >
            {m.home_plugins_your_format()}
          </Link>
        </li>
      </ul>
    </Section>
  );
}

/** The inlang tools, grouped by what each one is for. */
export function EcosystemSection() {
  const tools: Tool[] = [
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
      tag: m.home_ecosystem_paraglide_tag(),
      name: "Paraglide JS",
      body: m.home_ecosystem_paraglide_body(),
      href: "https://paraglidejs.com",
      external: true,
      icon: <ToolImage src="/images/home/paraglide.png" />,
    },
    {
      tag: m.home_ecosystem_cli_tag(),
      name: "inlang CLI",
      body: m.home_ecosystem_cli_body(),
      href: "/m/2qj2w8pu/app-inlang-cli",
      icon: <ToolImage src="/images/home/cli.png" />,
    },
    {
      tag: m.home_ecosystem_sdk_tag(),
      name: "SDK",
      body: m.home_ecosystem_sdk_body(),
      href: "/docs/getting-started",
      icon: (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-panel font-mono text-[15px] font-semibold text-cyan-700">
          {"{ }"}
        </span>
      ),
    },
  ];

  return (
    <Section id="ecosystem">
      <SectionHeading>{m.home_ecosystem_heading()}</SectionHeading>
      <SectionLead>{m.home_ecosystem_lead()}</SectionLead>
      <ul className="mt-6 grid gap-4 md:grid-cols-2">
        {tools.map((tool) => (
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
    "flex h-full items-start gap-4 rounded-2xl border border-line bg-white p-6 transition-colors hover:border-ink-faint";
  const content = (
    <>
      {tool.icon}
      <span className="flex min-w-0 flex-col gap-1.5">
        <MonoLabel className="text-ink-faint">{tool.tag}</MonoLabel>
        <span className="text-[18px] font-semibold tracking-[-0.015em]">
          {tool.name}
        </span>
        <span className="text-[14.5px] leading-[1.6] text-ink-muted">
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
