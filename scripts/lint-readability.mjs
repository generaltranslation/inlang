/**
 * Checks the readability of everything inlang shows to its users with
 * gt-grader: docs, website, CLI output, and error messages.
 *
 * Usage: node scripts/lint-readability.mjs [--warnings] [path...]
 *
 * Exits with 1 if there is a blocking issue. Pass --warnings to also list the
 * advisory issues, which never fail the check.
 *
 * To skip one block of text, table or string, put a comment with a reason on the line above it:
 *
 *   <!-- readability-ignore: quotes the specification -->
 *   # readability-ignore: quotes the specification
 *   // readability-ignore: quotes the specification
 *
 * JSON has no comments, so nothing in it can be skipped.
 *
 * Translations are not checked, because gt-grader only grades US English.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { Grader } from "gt-grader";
import { defaultPlugins, sentenceDifficulty } from "gt-grader/plugins";
import { readBlocks, readComments } from "./readability-readers.mjs";

const DEFAULT_PATHS = [
  "README.md",
  "CONTRIBUTING.md",
  "blog/**/*.md",
  "docs/**/*.md",
  "packages/**/*.md",
  // The changelogs are generated from these.
  ".changeset/*.md",
  "packages/website-v2/messages/en.json",
  "packages/website-v2/public/llms.txt",
  "docs/table_of_contents.json",
  "packages/**/marketplace-manifest.json",
  "packages/marketplace-registry/external/*.json",
  "packages/**/package.json",
  "packages/**/src/**/*.ts",
  "packages/**/src/**/*.tsx",
];
const EXCLUDED =
  /(^|\/)CHANGELOG\.md$|\.(test|test-d|test-util|bench|stories)\.|\.gen\.ts$|\/(tests?|fixtures|examples?|mocks?)\//;
/** The JSON files that hold text. Others, such as tsconfig.json, are skipped. */
const TEXT_JSON =
  /(^|\/)(messages\/en|package|marketplace-manifest|table_of_contents)\.json$|\/marketplace-registry\/external\//;
/** Published before this check existed. New posts are checked. */
const OLD_BLOG_POSTS = new Set([
  "blog/addressing-tanstack-feedback/index.md",
  "blog/dont-lazy-load/index.md",
  "blog/git-as-sdk/index.md",
  "blog/human-readable-message-ids/index.md",
  "blog/icu-messageformat-v1-plugin/index.md",
  "blog/inlang-check/index.md",
  "blog/inlang-refactor/index.md",
  "blog/inlang-v0-2/index.md",
  "blog/inlang-v2-release/index.md",
  "blog/intro.md",
  "blog/new-website/index.md",
  "blog/official-i18next-inlang-init/index.md",
  "blog/pre-v0-2-history/index.md",
  "blog/tanstack-ci/index.md",
  "blog/update-on-inlang-v2/index.md",
  "blog/version-control-features-in-fink/index.md",
]);

/** Issues that fail the check. Everything else gt-grader finds is a warning. */
const BLOCKING = {
  "difficulty.veryHard": "very hard to read, split or simplify the sentence",
  "english.filler": "filler, remove it",
  "english.intensifier": "intensifier, remove it",
  "english.qualifier": "qualifier, remove it or be specific",
  "english.negativeOrIndirect": "indirect, say it directly",
};

const args = process.argv.slice(2);
const showWarnings = args.includes("--warnings");
const paths = args.filter((arg) => arg !== "--warnings");

/**
 * The Technical level of the gt.page editor, because our readers are
 * developers. gt-grader defaults to the Normal level, 10 and 14.
 */
const TECHNICAL = { hard: 14, veryHard: 18 };

const grader = new Grader({
  plugins: defaultPlugins.map((plugin) =>
    plugin.name === "difficulty" ? sentenceDifficulty(TECHNICAL) : plugin
  ),
});
let errors = 0;
let warnings = 0;

const files = listFiles(paths.length > 0 ? paths : DEFAULT_PATHS);
if (files.length === 0) {
  console.error("No files found.");
  process.exit(1);
}

for (const file of files) {
  const source = readFileSync(file, "utf8");
  const sourceLines = source.split("\n");
  const ignoreLines = new Set();
  let blocks;
  let comments;
  try {
    blocks = readBlocks(file, source);
    comments = readComments(file, source);
  } catch (error) {
    report(file, 1, "error: can't read the file", error.message);
    errors++;
    continue;
  }
  for (const { text, line, endLine } of comments) {
    if (!text.includes("readability-ignore")) continue;
    if (/readability-ignore:\s*(?!-->|\*\/)\S/.test(text)) {
      ignoreLines.add(endLine);
    } else {
      report(
        file,
        line,
        "error: add a reason, as in",
        "readability-ignore: reason"
      );
      errors++;
    }
  }
  for (const { text, opaque, lines, parentLines = [] } of blocks) {
    const starts = [lines[0]?.line, ...parentLines];
    if (starts.some((line) => isIgnored(sourceLines, ignoreLines, line))) {
      continue;
    }
    if (isQuotation(text, opaque)) continue;
    for (const { type, range } of grader.grade(text, { opaque }).issues) {
      const found = text.slice(range.start, range.end);
      // "Fails to compile" describes a real failure, so it is not indirect.
      if (/^fail(s|ed|ing)?\s+to$/i.test(found)) continue;
      const message = BLOCKING[type];
      if (message) errors++;
      else warnings++;
      if (!message && !showWarnings) continue;
      const { line } = lines.findLast(({ start }) => start <= range.start);
      report(
        file,
        line,
        `${message ? `error: ${message}` : "warning"} (${type})`,
        found
      );
    }
  }
}

console.log(
  `Checked ${files.length} files: ${errors} errors, ${warnings} warnings.`
);
if (warnings > 0 && !showWarnings) {
  console.log("Run `pnpm lint:readability --warnings` to list the warnings.");
}
process.exitCode = errors > 0 ? 1 : 0;

function listFiles(patterns) {
  const output = execFileSync(
    "git",
    [
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
      "--",
      ...patterns.map((pattern) =>
        pattern.includes("*") ? `:(glob)${pattern}` : pattern
      ),
    ],
    { encoding: "utf8" }
  );
  return [...new Set(output.split("\0"))].filter(
    (file) =>
      (/\.(md|[jt]sx?)$|(^|\/)llms\.txt$/.test(file) || TEXT_JSON.test(file)) &&
      !EXCLUDED.test(file) &&
      !OLD_BLOG_POSTS.has(file) &&
      existsSync(file)
  );
}

function report(file, line, message, text) {
  console.log(`${file}:${line} ${message}\n  ${text}\n`);
}

/** Whether the closest line above that is not blank ends an ignore comment. */
function isIgnored(sourceLines, ignoreLines, line) {
  if (line === undefined) return false;
  const above = sourceLines
    .slice(0, line - 1)
    .findLastIndex((text) => text.trim());
  return ignoreLines.has(above + 1);
}

/**
 * Whether the whole block is a quotation, such as a testimonial. Those are
 * someone else's words. Quotation marks inside inline code don't count.
 */
function isQuotation(text, opaque) {
  let prose = text;
  for (const { start, end } of opaque) {
    prose = prose.slice(0, start) + "x".repeat(end - start) + prose.slice(end);
  }
  return /^["“][^"“”]*["”]$/.test(prose.trim());
}
