import { useState } from "react";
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
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-[13px] font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
      aria-label={m.header_github_stars_aria({ stars: formatted })}
    >
      <span className="text-yellow-500" aria-hidden="true">
        ★
      </span>
      {formatted}
      <span className="font-medium text-slate-400">GitHub</span>
    </a>
  );
}

export default function Header() {
  const location = useLocation();
  const pathname = stripLocalePrefix(location.pathname);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const githubStars = getGithubStars("generaltranslation/inlang");
  const ecosystemLinks = [
    { label: m.header_tools(), to: "/c/tools" as const },
    { label: m.header_plugins(), to: "/c/plugins" as const },
  ];

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-[60px] max-w-[1200px] items-center gap-6 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5 text-slate-900 transition-opacity hover:opacity-75"
          onClick={() => setMobileMenuOpen(false)}
        >
          <img
            src="/favicon/safari-pinned-tab.svg"
            alt=""
            className="h-[26px] w-[26px]"
          />
          <span className="text-[16.5px] font-semibold tracking-tight">
            inlang
          </span>
        </Link>

        <nav className="hidden items-center gap-[22px] text-sm font-medium md:flex">
          <a
            href="https://paraglidejs.com"
            className="font-semibold text-cyan-700 hover:text-cyan-800"
          >
            {m.header_paraglide()}
          </a>
          <Link
            {...docsHome}
            className={
              pathname.startsWith("/docs")
                ? "text-cyan-700"
                : "text-slate-700 hover:text-cyan-700"
            }
          >
            {m.header_docs()}
          </Link>
          <Link
            to="/blog"
            className={
              pathname.startsWith("/blog")
                ? "text-cyan-700"
                : "text-slate-700 hover:text-cyan-700"
            }
          >
            {m.header_blog()}
          </Link>
        </nav>

        <div className="ml-auto hidden items-center gap-3 md:flex">
          <LanguageSwitcher />
          <GithubStars count={githubStars} />
          <a
            href="https://paraglidejs.com"
            className="whitespace-nowrap rounded-lg bg-cyan-700 px-[15px] py-2 text-[13.5px] font-semibold text-white transition-colors hover:bg-cyan-800"
          >
            {m.header_get_paraglide()}
          </a>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((open) => !open)}
          className="ml-auto flex h-9 w-9 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 md:hidden"
          aria-label={m.header_toggle_navigation()}
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? (
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          ) : (
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          )}
        </button>
      </div>

      <div className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto hidden max-w-[1200px] items-center gap-5 px-4 py-2 sm:px-6 md:flex lg:px-8">
          <span className="shrink-0 font-mono text-[10.5px] font-semibold tracking-[0.12em] text-slate-400">
            {m.header_built_on_inlang()}
          </span>
          <nav className="flex items-center gap-5 text-[13.5px] font-medium">
            <a
              href="https://paraglidejs.com"
              className="font-semibold text-slate-800 hover:text-cyan-700"
            >
              {m.header_paraglide()}
            </a>
            {ecosystemLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={
                  pathname === link.to
                    ? "font-semibold text-cyan-700"
                    : "text-slate-600 hover:text-slate-900"
                }
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <nav className="mx-auto flex max-w-[1200px] flex-col gap-1 text-sm font-medium">
            <a
              href="https://paraglidejs.com"
              className="rounded-md px-3 py-2 font-semibold text-cyan-700 hover:bg-slate-50"
              onClick={() => setMobileMenuOpen(false)}
            >
              {m.header_paraglide()}
            </a>
            <Link
              {...docsHome}
              className="rounded-md px-3 py-2 text-slate-700 hover:bg-slate-50"
              onClick={() => setMobileMenuOpen(false)}
            >
              {m.header_docs()}
            </Link>
            <Link
              to="/blog"
              className="rounded-md px-3 py-2 text-slate-700 hover:bg-slate-50"
              onClick={() => setMobileMenuOpen(false)}
            >
              {m.header_blog()}
            </Link>
            <div className="my-2 border-t border-slate-200" />
            <span className="px-3 pb-1 font-mono text-[10.5px] font-semibold tracking-[0.12em] text-slate-400">
              {m.header_built_on_inlang()}
            </span>
            {ecosystemLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="rounded-md px-3 py-2 text-slate-700 hover:bg-slate-50"
                onClick={() => setMobileMenuOpen(false)}
              >
                {link.label}
              </Link>
            ))}
            <div className="mt-3 flex flex-wrap items-center gap-3 px-3">
              <LanguageSwitcher dropdownPosition="above" align="start" />
              <GithubStars count={githubStars} />
              <a
                href="https://paraglidejs.com"
                className="rounded-lg bg-cyan-700 px-4 py-2 text-[13.5px] font-semibold text-white"
                onClick={() => setMobileMenuOpen(false)}
              >
                {m.header_get_paraglide()}
              </a>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
