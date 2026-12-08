import fs from "node:fs/promises";
import { createRequire } from "node:module";
import nodePath from "node:path";
import { pathToFileURL } from "node:url";
import type { ProjectSettings } from "@inlang/sdk";
import { log } from "../../utilities/log.js";
import type { SourceCodeByFile } from "./providers/types.js";

/**
 * General Translation's analysis of Paraglide JS usages. Resolved from the
 * project, as General Translation's CLI does, so that the CLI doesn't install
 * its parsers for every project.
 */
const PARAGLIDE_PACKAGE = "@generaltranslation/paraglide-js";
const PARAGLIDE_COMPILER = `${PARAGLIDE_PACKAGE}/compiler`;

/** Lines sent above and below a usage, as General Translation's CLI sends for React. */
const SNIPPET_RADIUS = 5;

/**
 * Usages sent per message: each plural form of a message is a text with the
 * same usages, and a request has up to 50 texts.
 */
const MAX_SNIPPETS = 3;

/** The settings of the inlang message format plugin, which Paraglide JS uses. */
const MESSAGE_FORMAT = "plugin.inlang.messageFormat";

/** `{languageTag}` is the placeholder's name in Paraglide JS 1 projects. */
const LOCALE_PLACEHOLDER = /\{(?:locale|languageTag)\}/g;

/**
 * The source code around each message's usages, by bundle id, from the
 * metadata files `@generaltranslation/paraglide-js` writes next to the base
 * locale's message files of the inlang message format (`messages/en.json` →
 * `messages/en.metadata.json`). When the project lists the package as a
 * dependency, they are written again first; else the files written before
 * are read.
 */
export async function sourceCodeByBundle(args: {
  projectPath: string;
  settings: ProjectSettings;
}): Promise<Map<string, SourceCodeByFile>> {
  const byBundle = new Map<string, SourceCodeByFile>();
  // inlang resolves a path pattern from the directory that holds the project
  const root = nodePath.dirname(nodePath.resolve(args.projectPath));
  const messageFiles = [args.settings[MESSAGE_FORMAT]?.pathPattern]
    .flat()
    .filter((pattern): pattern is string => typeof pattern === "string")
    .map((pattern) =>
      nodePath.resolve(
        root,
        pattern.replace(LOCALE_PLACEHOLDER, args.settings.baseLocale),
      ),
    );
  if (messageFiles.length === 0) return byBundle;

  await collectContext(root);
  for (const file of messageFiles) {
    let metadata: unknown;
    try {
      metadata = JSON.parse(
        await fs.readFile(file.replace(/\.json$/, ".metadata.json"), "utf8"),
      );
    } catch {
      // none written, or unreadable: its messages are sent without it
      continue;
    }
    addSourceCode(metadata, [], byBundle);
  }
  return byBundle;
}

/** Writes the metadata files with `PARAGLIDE_COMPILER`, if the project lists it. */
async function collectContext(root: string): Promise<void> {
  if (!(await listsParaglidePackage(root))) return;
  let compiler: string;
  try {
    compiler = createRequire(nodePath.join(root, "package.json")).resolve(
      PARAGLIDE_COMPILER,
    );
  } catch {
    return;
  }
  log.info("Collecting the source code around each message's usages…");
  try {
    const { collectContext } = await import(pathToFileURL(compiler).href);
    await collectContext({
      root,
      logger: { warn: (message: string) => log.warn(message), info: () => {} },
    });
  } catch (error) {
    log.warn(
      `Couldn't collect the source code around each message's usages: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/**
 * Whether the `package.json` of the project, or of a folder above it such as a
 * workspace root, lists `PARAGLIDE_PACKAGE`. Resolving it isn't enough: in a
 * monorepo, that also finds the copy another package installed, through
 * hoisting or `NODE_PATH`, and would collect code from packages that didn't
 * choose to send it.
 */
async function listsParaglidePackage(root: string): Promise<boolean> {
  for (let directory = root; ; directory = nodePath.dirname(directory)) {
    try {
      const { dependencies, devDependencies } = JSON.parse(
        await fs.readFile(nodePath.join(directory, "package.json"), "utf8"),
      );
      if (PARAGLIDE_PACKAGE in { ...dependencies, ...devDependencies })
        return true;
    } catch {
      // none here, or unreadable
    }
    if (nodePath.dirname(directory) === directory) return false;
  }
}

/**
 * Adds the `sourceCode` of each message of a metadata file, which is shaped
 * like its message file: `{ "nav": { "home": { "sourceCode": … } } }` is that
 * of the bundle `nav.home`.
 */
function addSourceCode(
  node: unknown,
  path: string[],
  byBundle: Map<string, SourceCodeByFile>,
): void {
  if (!isObject(node)) return;
  for (const [key, value] of Object.entries(node)) {
    // else a group or a message named `sourceCode`
    const sourceCode = key === "sourceCode" ? trimmed(value) : undefined;
    if (sourceCode) byBundle.set(path.join("."), sourceCode);
    else addSourceCode(value, [...path, key], byBundle);
  }
}

/**
 * The first `MAX_SNIPPETS` usages, each with `SNIPPET_RADIUS` lines around
 * it; undefined if `value` isn't snippets by file.
 */
function trimmed(value: unknown): SourceCodeByFile | undefined {
  if (!isObject(value)) return undefined;
  const result: SourceCodeByFile = {};
  let count = 0;
  for (const [file, snippets] of Object.entries(value)) {
    if (!Array.isArray(snippets)) return undefined;
    for (const snippet of snippets) {
      if (count === MAX_SNIPPETS) return result;
      const { before, target, after } = snippet ?? {};
      if (![before, target, after].every((part) => typeof part === "string"))
        continue;
      (result[file] ??= []).push({
        before: before.split("\n").slice(-SNIPPET_RADIUS).join("\n"),
        target,
        after: after.split("\n").slice(0, SNIPPET_RADIUS).join("\n"),
      });
      count++;
    }
  }
  return count > 0 ? result : undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
