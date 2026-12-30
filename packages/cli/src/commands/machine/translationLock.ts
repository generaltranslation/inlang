import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import nodePath from "node:path";
import { isEmptyPattern, type BundleNested } from "@inlang/sdk";
import { planBundleTranslation } from "./machineTranslateBundle.js";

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
 * translation's marks it edited by a person. An entry without a target hash,
 * of a missing translation or of one a run didn't confirm as saved, counts
 * whatever is there later as made from its source. `placeholder` marks an
 * unconfirmed entry written by `recordMissing` (both absent keys and blank
 * placeholders whose selectors differ from a plural source), distinguishing
 * it from a saved translation awaiting reload confirmation. `handEdited`
 * remembers a hand-filled placeholder after the source later adopts its selectors.
 */
export type TranslationLock = Record<
  string,
  Record<
    string,
    {
      source: string;
      target: string;
      placeholder?: boolean;
      handEdited?: boolean;
    }
  >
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
 * The lock, or `"missing"`, or `"unreadable"` for one that isn't a JSON object, as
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
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return "unreadable";
  }
  const lock: TranslationLock = Object.create(null);
  for (const [locale, entries] of Object.entries(Object(parsed))) {
    for (const [id, entry] of Object.entries(Object(entries))) {
      const { source, target, placeholder, handEdited } = Object(entry);
      if (typeof source === "string" && typeof target === "string") {
        (lock[locale] ??= Object.create(null))[id] = {
          source,
          target,
          ...(placeholder === true ? { placeholder: true } : {}),
          ...(handEdited === true ? { handEdited: true } : {}),
        };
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
  await fs.writeFile(
    path,
    locales.length > 0 ? `{\n${locales.join(",\n")}\n}\n` : "{}\n",
  );
}

/** A translation's place in the lock, as `lockKey(locale, bundleId)`. */
export function lockKey(locale: string, id: string): string {
  return `${locale}\0${id}`;
}

/**
 * A translation's hashes: of its source, of itself, and of its texts alone
 * (see `textsHash`).
 */
export type Hashes = { source: string; target: string; texts: string };

/**
 * The hashes of the translations in `locales` that aren't missing, by
 * `lockKey`. A blank translation is missing if translating would fill one of
 * its forms from source text (see `fillsFromText`).
 */
export function hashesOf(args: {
  bundles: BundleNested[];
  sourceLocale: string;
  locales: string[];
}): Map<string, Hashes> {
  const hashes = new Map<string, Hashes>();
  for (const bundle of args.bundles) {
    if (!bundle.messages.some((m) => m.locale === args.sourceLocale)) continue;
    const source = sourceHash(bundle, args.sourceLocale);
    for (const locale of args.locales) {
      if (locale === args.sourceLocale) continue;
      const message = bundle.messages.find((m) => m.locale === locale);
      if (!message?.variants.length) continue;
      const blank = message.variants.every((v) => isEmptyPattern(v.pattern));
      if (blank && fillsFromText(bundle, args.sourceLocale, locale)) continue;
      hashes.set(lockKey(locale, bundle.id), {
        source,
        target: targetHash(bundle, message),
        texts: textsHash(message),
      });
    }
  }
  return hashes;
}

/**
 * Whether translating would fill a form of the bundle's `locale` from source
 * text, planned as for the default provider, which uses context. A blank
 * source form can't fill one, and the locale may use only that form.
 */
function fillsFromText(
  bundle: BundleNested,
  sourceLocale: string,
  locale: string,
): boolean {
  const plan = planBundleTranslation({
    bundle,
    sourceLocale,
    targetLocales: [locale],
    supportsContext: true,
  });
  return (
    "missing" in plan &&
    plan.missing.some(
      ({ sourceVariant }) => !isEmptyPattern(sourceVariant.pattern),
    )
  );
}

/**
 * Excludes unconfirmed blank placeholders that the normal planner skips only
 * because their selectors differ from the source's, removing their keys from
 * `hashes` in place. The locale-less plan is just for this check; a confirmed
 * blank, or an existing unconfirmed entry without `placeholder: true` (such as
 * a blank saved before reload confirmed it), keeps its lock history and follows
 * the normal outdated-translation path.
 */
function excludeUnconfirmedBlankPlaceholders(args: {
  lock: TranslationLock;
  bundles: BundleNested[];
  sourceLocale: string;
  locales: string[];
  hashes: Map<string, Hashes>;
}): void {
  for (const bundle of args.bundles) {
    for (const locale of new Set(args.locales)) {
      if (locale === args.sourceLocale) continue;
      const key = lockKey(locale, bundle.id);
      if (!args.hashes.has(key)) continue;
      const message = bundle.messages.find((m) => m.locale === locale);
      const entry = args.lock[locale]?.[bundle.id];
      if (
        !message?.variants.length ||
        message.variants.some((v) => !isEmptyPattern(v.pattern)) ||
        entry?.target ||
        (entry && entry.placeholder !== true)
      )
        continue;
      const withoutLocale = {
        ...bundle,
        messages: bundle.messages.filter((m) => m.locale !== locale),
      };
      if (fillsFromText(withoutLocale, args.sourceLocale, locale)) {
        args.hashes.delete(key);
      }
    }
  }
}

/**
 * Compares the translations in `locales` with the lock. A translation without
 * an entry gets one as it is now; a missing one gets the current source (see
 * `recordMissing`), so that a translation deleted to be translated again is
 * new; and entries of bundles that no longer exist are removed. `changed`
 * says whether the lock changed. Returns the hashes of the translations as
 * they are, the translations made from an older source message, and the ids
 * of the messages edited since they were made (see `TranslationLock`).
 */
export function compareWithLock(args: {
  lock: TranslationLock;
  bundles: BundleNested[];
  sourceLocale: string;
  locales: string[];
}) {
  const hashes = hashesOf(args);
  excludeUnconfirmedBlankPlaceholders({ ...args, hashes });
  const result = {
    hashes,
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
  result.changed = recordMissing({ ...args, hashes });
  for (const bundle of args.bundles) {
    // a locale given twice is compared once
    for (const locale of new Set(args.locales)) {
      const current = hashes.get(lockKey(locale, bundle.id));
      if (!current) continue;
      const entry = args.lock[locale]?.[bundle.id];
      if (!entry) {
        (args.lock[locale] ??= Object.create(null))[bundle.id] = {
          source: current.source,
          target: current.target,
        };
        result.changed = true;
        continue;
      }
      // A placeholder filled with different selectors is a hand edit, even
      // when its lock target has not been confirmed yet. Remember that fact:
      // a later source may adopt the same selectors. A fill that adopts the
      // source's selectors on first sight is a save from that source instead.
      const placeholder = entry.placeholder === true;
      const message = bundle.messages.find((m) => m.locale === locale)!;
      const source = bundle.messages.find(
        (m) => m.locale === args.sourceLocale,
      )!;
      const selectorNames = (message: Message) =>
        message.selectors
          .map(({ name }) => name)
          .sort()
          .join();
      const handFilled =
        placeholder &&
        !entry.target &&
        message.variants.some((v) => !isEmptyPattern(v.pattern)) &&
        selectorNames(message) !== selectorNames(source);
      if (handFilled) {
        entry.handEdited = true;
        result.changed = true;
      }
      if (placeholder) {
        delete entry.placeholder;
        result.changed = true;
      }
      const edited =
        entry.target !== current.target &&
        (entry.target !== "" || entry.handEdited === true);
      if (!entry.target && !entry.handEdited) {
        entry.target = current.target;
        result.changed = true;
      }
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
 * Gives each missing translation in `locales` an entry with the current source
 * and no target, so that one added by hand later, as while no provider is set
 * up, is translated again once its source changes. Removes the entries of
 * deleted bundles and, in `locales`, of bundles without a source message and
 * of the source locale. Returns whether the lock changed.
 */
function recordMissing(args: {
  lock: TranslationLock;
  bundles: BundleNested[];
  sourceLocale: string;
  locales: string[];
  hashes: Map<string, Hashes>;
}): boolean {
  let changed = false;
  /** the source hashes of the bundles with a source message, by id */
  const sources = new Map<string, string>();
  for (const bundle of args.bundles) {
    if (bundle.messages.some((m) => m.locale === args.sourceLocale)) {
      sources.set(bundle.id, sourceHash(bundle, args.sourceLocale));
    }
  }
  const ids = new Set(args.bundles.map((bundle) => bundle.id));
  for (const [locale, entries] of Object.entries(args.lock)) {
    const compared = args.locales.includes(locale);
    for (const id of Object.keys(entries)) {
      const unmade =
        compared &&
        !args.hashes.has(lockKey(locale, id)) &&
        (!sources.has(id) || locale === args.sourceLocale);
      if (!ids.has(id) || unmade) {
        delete entries[id];
        changed = true;
      }
    }
  }
  for (const [id, source] of sources) {
    for (const locale of args.locales) {
      if (locale === args.sourceLocale) continue;
      const key = lockKey(locale, id);
      if (args.hashes.has(key)) continue;
      const entry = args.lock[locale]?.[id];
      if (
        entry &&
        !entry.target &&
        entry.placeholder === true &&
        entry.source === source
      )
        continue;
      // Mark entries written for missing translations or detected placeholders
      // positively so a blank added later is still treated as a placeholder,
      // while leaving legacy unmarked save checkpoints untouched.
      (args.lock[locale] ??= Object.create(null))[id] = {
        source,
        target: "",
        placeholder: true,
      };
      changed = true;
    }
  }
  return changed;
}

/**
 * Carries the lock over a run's save, from the project as the run loaded it
 * (`before`) to the project as it loads after the save (`after`). Nothing
 * but the run writes the files meanwhile, so a translation or source that
 * reads back otherwise only changed through the save: a plugin can write a
 * message differently from what it was given, and other locales' files can
 * change how it reads back, as i18next's plurals do. So an entry that matched
 * before takes the hashes after; an edited one stays edited.
 *
 * A translation the run wrote gets the hashes after, from the current source
 * unless it filled an outdated translation, if its locale was saved, or if
 * its new texts are on disk, as after a save that failed partway. Only its
 * texts show that: another locale's save can change everything else.
 *
 * Texts that change otherwise were edited on disk during the run, which a
 * save keeps if it doesn't change their file: an edited source
 * (`editedSources`) keeps the hash of the source that was translated, so that
 * the next run translates it again, and an edited translation keeps its hash,
 * so that it stays edited.
 */
export function reconcileLock(args: {
  lock: TranslationLock;
  before: Map<string, Hashes>;
  after: Map<string, Hashes>;
  /** the translations the run wrote, by `lockKey` */
  written: Map<
    string,
    {
      saved: boolean;
      fromCurrentSource: boolean;
      /** the hash of the source it was translated from */
      source: string;
      texts: string;
    }
  >;
  /** the bundles whose source texts changed on disk during the run */
  editedSources?: ReadonlySet<string>;
}): void {
  for (const [key, after] of args.after) {
    const [locale, id] = key.split("\0") as [string, string];
    const entry = args.lock[locale]?.[id];
    const before = args.before.get(key);
    const written = args.written.get(key);
    // texts it didn't change, as for a source whose forms were only
    // reordered, don't show it was written
    const textsWritten =
      after.texts === written?.texts && before?.texts !== written.texts;
    const sourceEdited = args.editedSources?.has(id) ?? false;
    if (written && (written.saved || textsWritten)) {
      (args.lock[locale] ??= Object.create(null))[id] = {
        source:
          written.fromCurrentSource || !entry
            ? sourceEdited
              ? written.source
              : after.source
            : entry.source,
        target: after.target,
      };
    } else if (entry && before) {
      if (entry.target === before.target && after.texts === before.texts)
        entry.target = after.target;
      if (entry.source === before.source && !sourceEdited)
        entry.source = after.source;
    }
  }
}

/**
 * The bundles whose source forms differ between the project as a run loaded
 * it (`before`) and as it loads after the run's save (`after`): their texts
 * with their literal matches, so that swapping the texts of two plural forms
 * is a change, in any order. A run doesn't write sources, so these only
 * change through an edit on disk; the selectors and catch-all matches that
 * another locale's save can change (see `content`) are left out.
 */
export function editedSources(
  before: BundleNested[],
  after: BundleNested[],
  sourceLocale: string,
): Set<string> {
  const textsOf = (bundle: BundleNested) => {
    const message = bundle.messages.find((m) => m.locale === sourceLocale);
    return message && hash(variantsOf(message).map(stableJson).sort());
  };
  const textsBefore = new Map(before.map((b) => [b.id, textsOf(b)]));
  const edited = new Set<string>();
  for (const bundle of after) {
    const texts = textsBefore.get(bundle.id);
    if (texts !== undefined && texts !== textsOf(bundle)) edited.add(bundle.id);
  }
  return edited;
}

/**
 * The source's hash covers what decides the text it shows (see `content`)
 * and the declarations that uses.
 */
export function sourceHash(bundle: BundleNested, sourceLocale: string): string {
  const message = bundle.messages.find((m) => m.locale === sourceLocale)!;
  // the same message is another source in another locale
  return hash({
    sourceLocale,
    ...content(bundle, message),
  });
}

/**
 * The hash of a translation's texts alone, without its forms, their order or
 * its selectors, which a plugin or another locale's save can change: the
 * texts show that a translation was written.
 */
export function textsHash(message: Message): string {
  return hash(
    variantsOf(message)
      .map(({ pattern }) => stableJson(pattern))
      .sort(),
  );
}

/**
 * A translation's hash covers what decides the text it shows (see `content`)
 * and the declarations that uses, so that an edit to a local only it uses is
 * an edit. It is taken from the project as loaded from disk, as the plugin wrote
 * it (see `translateCommandAction`).
 */
export function targetHash(bundle: BundleNested, message: Message): string {
  return hash(content(bundle, message));
}

/**
 * What decides the text a message shows: its variants in the project's
 * order, by id (see `orderLikeSource`), as runtimes show the first that
 * matches, with their literal matches and patterns, and the declarations
 * those use.
 *
 * Not its selectors, nor catch-all matches, which match any value: a plugin
 * infers them from the bundle's other locales, as i18next adds a `count`
 * selector to every locale when one has a `_zero` form, so they change when
 * another locale does.
 */
function content(bundle: BundleNested, message: Message) {
  const variants = variantsOf(message);
  return { declarations: declarationsOf(bundle, variants), variants };
}

/**
 * The declarations `variants` use, in a stable order. A plugin infers a
 * bundle's declarations from all its locales, in the order it read them, so
 * a variable only another locale uses is one too.
 */
function declarationsOf(
  bundle: BundleNested,
  variants: ReturnType<typeof variantsOf>,
): string[] {
  const used = variableNames(variants.map(({ pattern }) => pattern));
  for (const { matches } of variants) {
    for (const { key } of matches) used.add(key);
  }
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
 * A message's variants without their ids, in the project's order, as a
 * plugin writes and reads them back: literal matches only (see `content`), in
 * a stable order, as the message-format plugin writes selectors
 * alphabetically; adjacent text parts joined and empty values left out.
 */
function variantsOf(message: Message) {
  return message.variants
    .slice()
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((variant) => ({
      matches: variant.matches
        .filter((match) => match.type === "literal-match")
        .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)),
      pattern: variant.pattern.reduce<typeof variant.pattern>((parts, part) => {
        const last = parts.at(-1);
        if (part.type === "text" && last?.type === "text") {
          parts[parts.length - 1] = {
            ...last,
            value: last.value + part.value,
          };
        } else if (part.type !== "text" || part.value) parts.push(part);
        return parts;
      }, []),
    }));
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
