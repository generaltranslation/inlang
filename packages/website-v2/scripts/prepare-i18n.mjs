import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const websiteDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(websiteDir, "../..");
const i18nDir = path.join(websiteDir, "content-i18n");
const messagesDir = path.join(websiteDir, "messages");

const settingsPath = path.join(websiteDir, "project.inlang/settings.json");
const settings = JSON.parse(readFileSync(settingsPath, "utf8"));
const baseLocale = settings.baseLocale ?? "en";
const targetLocales = (settings.locales ?? []).filter(
  (locale) => locale !== baseLocale,
);

// Blog slugs that redirect to paraglidejs.com and do not need translation.
const redirectedBlogSlugs = new Set(["tanstack-ci", "dont-lazy-load"]);

function ensureDir(dir) {
  mkdirSync(dir, { recursive: true });
}

function copyMarkdownTree(srcDir, destDir, skipTopLevelDirs = new Set()) {
  if (!existsSync(srcDir)) return;
  ensureDir(destDir);
  for (const entry of readdirSync(srcDir)) {
    if (skipTopLevelDirs.has(entry)) continue;
    const srcPath = path.join(srcDir, entry);
    const destPath = path.join(destDir, entry);
    const stat = statSync(srcPath);
    if (stat.isDirectory()) {
      copyMarkdownTree(srcPath, destPath);
    } else if (entry.endsWith(".md")) {
      copyFileSync(srcPath, destPath);
    }
  }
}

export function prepareI18n() {
  // 1. Ensure stub target locale JSON files exist so Paraglide compiles cleanly
  // even when GT_API_KEY is absent (missing keys automatically fall back to en).
  ensureDir(messagesDir);
  for (const locale of targetLocales) {
    const localeMessagePath = path.join(messagesDir, `${locale}.json`);
    if (!existsSync(localeMessagePath)) {
      writeFileSync(
        localeMessagePath,
        `${JSON.stringify(
          { $schema: "https://inlang.com/schema/inlang-message-format" },
          null,
          2,
        )}\n`,
      );
    }
  }

  // 2. Stage English source Markdown & docs TOC under content-i18n/<baseLocale>/
  // so `gt translate` can read [locale] paths without polluting root docs/blog.
  // Recreate the staged base-locale tree so deleted/renamed docs don't linger,
  // without clearing target locale translations.
  const baseI18nDir = path.join(i18nDir, baseLocale);
  rmSync(baseI18nDir, { recursive: true, force: true });
  const docsSrc = path.join(repoRoot, "docs");
  const blogSrc = path.join(repoRoot, "blog");

  copyMarkdownTree(docsSrc, path.join(baseI18nDir, "docs"));
  const docsTocSrc = path.join(docsSrc, "table_of_contents.json");
  if (existsSync(docsTocSrc)) {
    ensureDir(path.join(baseI18nDir, "docs"));
    copyFileSync(
      docsTocSrc,
      path.join(baseI18nDir, "docs", "table_of_contents.json"),
    );
  }

  copyMarkdownTree(blogSrc, path.join(baseI18nDir, "blog"), redirectedBlogSlugs);

  // Ensure target locale dirs exist so Vite's import.meta.glob never sees a missing root.
  for (const locale of targetLocales) {
    ensureDir(path.join(i18nDir, locale, "docs"));
    ensureDir(path.join(i18nDir, locale, "blog"));
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  prepareI18n();
}
