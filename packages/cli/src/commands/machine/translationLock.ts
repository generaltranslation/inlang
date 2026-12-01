import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import nodePath from "node:path";
import type { BundleNested } from "@inlang/sdk";

type Message = BundleNested["messages"][number];

/**
 * Both levels are objects without a prototype (`Object.create(null)`), so
 * that a locale or bundle id such as `__proto__` or `constructor` is only an
 * entry.
 *
 * What each translation was made from: by locale, by bundle id, the hash of
 * the source message it was translated from and of the translation as it was
 * written. A source hash that differs from the current source's marks the
 * translation outdated; a target hash that differs from the current
 * translation's marks it edited by a person.
 */
export type TranslationLock = Record<
  string,
  Record<string, { source: string; target: string }>
>;

/**
 * Next to the project, as `project.translations.lock.json`: the SDK
 * gitignores everything in `project.inlang` but the settings.
 */
export function lockPath(projectPath: string): string {
  const resolved = nodePath.resolve(projectPath);
  return nodePath.join(
    nodePath.dirname(resolved),
    `${nodePath.basename(resolved, ".inlang")}.translations.lock.json`,
  );
}

/**
 * The lock, or `"missing"`, or `"unreadable"` for one that isn't JSON, as
 * after a merge conflict. A broken entry is unknown, never an error.
 */
export async function readLock(
  path: string,
): Promise<TranslationLock | "missing" | "unreadable"> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await fs.readFile(path, "utf8"));
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT"
      ? "missing"
      : "unreadable";
  }
  const lock: TranslationLock = Object.create(null);
  for (const [locale, entries] of Object.entries(Object(parsed))) {
    for (const [id, entry] of Object.entries(Object(entries))) {
      const { source, target } = Object(entry);
      if (typeof source === "string" && typeof target === "string") {
        (lock[locale] ??= Object.create(null))[id] = { source, target };
      }
    }
  }
  return lock;
}

/** Sorted, one entry per line, so that git merges it cleanly. */
export async function writeLock(
  path: string,
  lock: TranslationLock,
): Promise<void> {
  const locales = Object.keys(lock)
    .filter((locale) => Object.keys(lock[locale]!).length > 0)
    .sort()
    .map((locale) => {
      const entries = lock[locale]!;
      const lines = Object.keys(entries)
        .sort()
        .map(
          (id) => `    ${JSON.stringify(id)}: ${JSON.stringify(entries[id])}`,
        );
      return `  ${JSON.stringify(locale)}: {\n${lines.join(",\n")}\n  }`;
    });
  await fs.writeFile(path, `{\n${locales.join(",\n")}\n}\n`);
}

/**
 * Compares the translations in `locales` with the lock. A translation without
 * an entry gets one as it is now, and entries of translations or bundles that
 * no longer exist are removed, so that a translation deleted to be translated
 * again is new; `changed` says whether the lock changed. Returns the
 * translations made from an older source message, and the ids of the
 * messages edited since they were made (see `TranslationLock`).
 */
export function compareWithLock(args: {
  lock: TranslationLock;
  bundles: BundleNested[];
  sourceLocale: string;
  locales: string[];
}) {
  const result = {
    outdated: [] as Array<{
      locale: string;
      message: Message;
      edited: boolean;
      /** the current source's hash */
      source: string;
    }>,
    edited: new Set<string>(),
    changed: false,
  };
  const ids = new Set(args.bundles.map((bundle) => bundle.id));
  for (const entries of Object.values(args.lock)) {
    for (const id of Object.keys(entries)) {
      if (!ids.has(id)) {
        delete entries[id];
        result.changed = true;
      }
    }
  }
  for (const bundle of args.bundles) {
    if (!bundle.messages.some((m) => m.locale === args.sourceLocale)) continue;
    // a locale given twice is compared once
    for (const locale of new Set(args.locales)) {
      if (locale === args.sourceLocale) continue;
      const message = bundle.messages.find((m) => m.locale === locale);
      const entry = args.lock[locale]?.[bundle.id];
      if (!message?.variants.length) {
        if (entry) {
          delete args.lock[locale]![bundle.id];
          result.changed = true;
        }
        continue;
      }
      const current = {
        source: sourceHash(bundle, args.sourceLocale),
        target: targetHash(bundle, message),
      };
      if (!entry) {
        (args.lock[locale] ??= Object.create(null))[bundle.id] = current;
        result.changed = true;
        continue;
      }
      const edited = entry.target !== current.target;
      if (edited) result.edited.add(message.id);
      if (entry.source !== current.source) {
        result.outdated.push({
          locale,
          message,
          edited,
          source: current.source,
        });
      }
    }
  }
  return result;
}

/**
 * The source's hash covers its message, in the project's variant order
 * (runtimes select the first variant that matches, and the message-format
 * plugin keeps that order), and the declarations it uses.
 */
export function sourceHash(bundle: BundleNested, sourceLocale: string): string {
  const message = bundle.messages.find((m) => m.locale === sourceLocale)!;
  // the same message is another source in another locale
  return hash({
    sourceLocale,
    declarations: declarationsOf(bundle, message),
    message: content(message),
  });
}

/**
 * A translation's hash covers its message and the declarations it uses, so
 * that an edit to a local only it uses is an edit. Its variants are hashed
 * in a stable order: the message-format plugin moves a form that is never
 * selected, such as an `=0` after a French `one`, when it saves the file.
 */
export function targetHash(bundle: BundleNested, message: Message): string {
  const { selectors, variants } = content(message);
  return hash({
    declarations: declarationsOf(bundle, message),
    selectors,
    variants: variants.map(stableJson).sort(),
  });
}

/**
 * The declarations `message` uses, in a stable order. A plugin infers a
 * bundle's declarations from all its locales, in the order it read them, so
 * a variable only another locale uses is one too.
 */
function declarationsOf(bundle: BundleNested, message: Message): string[] {
  const used = variableNames(message);
  for (let size = -1; size !== used.size; ) {
    size = used.size;
    for (const declaration of bundle.declarations) {
      if (used.has(declaration.name)) variableNames(declaration, used);
    }
  }
  return bundle.declarations
    .filter((d) => used.has(d.name))
    .map(stableJson)
    .sort();
}

/** The names of the variables `value` refers to, added to `names`. */
function variableNames(value: unknown, names = new Set<string>()) {
  if (Array.isArray(value)) value.forEach((v) => variableNames(v, names));
  else if (value && typeof value === "object") {
    const { type, name } = value as { type?: unknown; name?: unknown };
    if (type === "variable-reference" && typeof name === "string") {
      names.add(name);
    }
    Object.values(value).forEach((v) => variableNames(v, names));
  }
  return names;
}

/**
 * The text of a message without its ids, as a plugin writes and reads it
 * back: adjacent text parts are joined, empty values left out, and selectors
 * and matches in a stable order, as the message-format plugin writes
 * selectors alphabetically. Variants are in the project's order, by id (see
 * `orderLikeSource`).
 */
function content(message: Message) {
  return {
    selectors: message.selectors.map(({ name }) => name).sort(),
    variants: message.variants
      .slice()
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map((variant) => ({
        matches: variant.matches
          .slice()
          .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)),
        pattern: variant.pattern.reduce<typeof variant.pattern>(
          (parts, part) => {
            const last = parts.at(-1);
            if (part.type === "text" && last?.type === "text") {
              parts[parts.length - 1] = {
                ...last,
                value: last.value + part.value,
              };
            } else if (part.type !== "text" || part.value) parts.push(part);
            return parts;
          },
          [],
        ),
      })),
  };
}

function hash(value: unknown): string {
  return createHash("sha256")
    .update(stableJson(value))
    .digest("hex")
    .slice(0, 16);
}

/** JSON with sorted keys, without undefined, null or empty arrays. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value)
      .filter(([, v]) => v != null && !(Array.isArray(v) && v.length === 0))
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}
