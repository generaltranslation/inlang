import { useEffect, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { getGithubStars } from "../github-stars-cache";
import { m } from "../paraglide/messages";
import { docsHome } from "../documentation/docsHome";
import { stripLocalePrefix } from "../i18n/config";
import { LanguageSwitcher } from "./LanguageSwitcher";

const formatStars = (count: number) => {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return count.toString();
};

function GithubStars({ count }: { count: number | null }) {
  const formatted = count ? formatStars(count) : "2k+";
  return (
    <a
      href="https://github.com/generaltranslation/inlang"
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 min-h-9 rounded-md border border-line px-3 text-[14px] font-medium text-ink transition-colors hover:border-line-strong hover:bg-surface"
      aria-label={m.header_github_stars_aria({ stars: formatted })}
    >
      <span className="text-brand-bright" aria-hidden="true">
        ★
      </span>
      {formatted}
      <span className="font-medium text-ink-faint">GitHub</span>
    </a>
  );
}

export default function Header() {
  const location = useLocation();
  const pathname = stripLocalePrefix(location.pathname);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const githubStars = getGithubStars("generaltranslation/inlang");
  const links = [
    { label: m.header_tools(), link: { to: "/c/tools" as const } },
    { label: m.header_plugins(), link: { to: "/c/plugins" as const } },
    { label: m.header_docs(), link: docsHome, section: "/docs" },
    { label: m.header_blog(), link: { to: "/blog" as const } },
  ].map(({ section, ...item }) => ({
    ...item,
    active: pathname.startsWith(section ?? item.link.to),
  }));

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header className="sticky top-0 z-50 w-full border-b border-line bg-paper">
      <div className="rail gutter flex h-[60px] items-center gap-7 border-transparent">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5"
          onClick={() => setMobileMenuOpen(false)}
        >
          <img
            src="/favicon/safari-pinned-tab.svg"
            alt=""
            className="h-[26px] w-[26px]"
          />
          <span className="text-[17px] font-medium tracking-[-0.02em]">
            inlang
          </span>
        </Link>

        <nav className="hidden items-center gap-1 text-[15px] md:flex">
          <a
            href="https://paraglidejs.com"
            className="rounded-md px-2.5 py-1.5 font-medium whitespace-nowrap text-brand transition-colors hover:bg-panel-soft"
          >
            {m.header_paraglide()}
          </a>
          {links.map(({ label, link, active }) => (
            <Link
              key={link.to}
              {...link}
              className={`rounded-md px-2.5 py-1.5 transition-colors hover:bg-surface hover:text-ink ${
                active ? "font-medium text-ink" : "text-ink-muted"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-3 md:flex">
          <div className="hidden items-center gap-3 lg:flex">
            <LanguageSwitcher />
            <GithubStars count={githubStars} />
          </div>
          <a
            href="https://paraglidejs.com"
            className="inline-flex min-h-9 items-center rounded-md bg-brand px-3.5 text-[14px] font-medium whitespace-nowrap text-paper transition-colors hover:bg-brand-strong"
          >
            {m.header_get_paraglide()}
          </a>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((open) => !open)}
          className="-mr-2 ml-auto flex h-11 w-11 items-center justify-center rounded-md hover:bg-surface md:hidden"
          aria-label={m.header_toggle_navigation()}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-menu"
        >
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path
              d={mobileMenuOpen ? "m6 6 12 12M18 6 6 18" : "M4 8h16M4 16h16"}
            />
          </svg>
        </button>
      </div>

      {mobileMenuOpen && (
        <div
          id="mobile-menu"
          className="absolute inset-x-0 top-full max-h-[calc(100dvh-61px)] overflow-y-auto border-y border-line bg-paper md:hidden"
        >
          <nav className="flex flex-col divide-y divide-line text-[17px]">
            <a
              href="https://paraglidejs.com"
              className="gutter py-4 font-medium text-brand"
              onClick={() => setMobileMenuOpen(false)}
            >
              {m.header_paraglide()}
            </a>
            {links.map(({ label, link, active }) => (
              <Link
                key={link.to}
                {...link}
                className={`gutter py-4 ${active ? "font-medium" : ""}`}
                onClick={() => setMobileMenuOpen(false)}
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="gutter flex flex-wrap items-center gap-3 border-t border-line py-5">
            <a
              href="https://paraglidejs.com"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-brand px-4 text-[16px] font-medium text-paper"
              onClick={() => setMobileMenuOpen(false)}
            >
              {m.header_get_paraglide()}
            </a>
            <GithubStars count={githubStars} />
            <LanguageSwitcher dropdownPosition="above" align="start" />
          </div>
        </div>
      )}
    </header>
  );
}
