/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { Command } from "commander";
import { getInlangProject } from "../../utilities/getInlangProject.js";
import { log, logError } from "../../utilities/log.js";
import {
  saveProjectToDirectory,
  selectBundleNested,
  upsertBundleNested,
  type BundleNested,
  type InlangProject,
  type VariantRow,
} from "@inlang/sdk";
import { projectOption } from "../../utilities/globalFlags.js";
import progessBar from "cli-progress";
import fs from "node:fs/promises";
import nodePath from "node:path";
import {
  planBundleTranslation,
  translateMissing,
  type BundleTranslationPlan,
  type MissingTranslation,
} from "./machineTranslateBundle.js";
import {
  GT_SETUP_URL,
  MachineTranslateError,
  parseMachineTranslateProviderName,
  PROVIDER_ENV,
  resolveMachineTranslateProvider,
} from "./providers/resolveProvider.js";
import type { AnyMachineTranslateProvider } from "./providers/types.js";
import { sourceCodeByBundle } from "./sourceCode.js";
import {
  compareWithLock,
  hashesOf,
  lockKey,
  reconcileLock,
  textsHash,
  editedSources,
  lockPath,
  readLock,
  sourceHash,
  targetHash,
  writeLock,
} from "./translationLock.js";
import { isInteractive } from "../cloud/index.js";

export const translate = new Command()
  .command("translate")
  .requiredOption(projectOption.flags, projectOption.description)
  .option("-q, --quiet", "don't log every tranlation.", false)
  .option(
    "--locale <source>",
    "Has no effect: the source locale is the project's baseLocale.",
  )
  .option(
    "--targetLocales <targets...>",
    "Comma separated list of target locales for translation.",
  )
  .option("-n, --nobar", "disable progress bar", false)
  .option(
    "--no-update-changed",
    "Only add missing translations: don't translate again the translations whose source message changed.",
  )
  .option(
    "--no-browser",
    "Sign in to General Translation with a code instead of a browser on this machine, also outside a terminal, as for coding agents.",
  )
  .option(
    "--provider <name>",
    `Translation provider for this project: google, deepl, openai, gt or demosjarco. Commit it in a package.json script; ${PROVIDER_ENV} in the shell overrides it, and it overrides .env.local and .env.`,
  )
  .description("Machine translate bundles.")
  .action(async (args: { force: boolean; project: string }) => {
    let exitCode = 0;
    try {
      const project = await getInlangProject({ projectPath: args.project });
      await translateAndSave({ project, path: args.project });
    } catch (error) {
      if (error instanceof MachineTranslateError) log.error(error.message);
      else logError(error);
      exitCode = 1;
    } finally {
      process.exit(exitCode);
    }
  });

/**
 * Translates and writes the translation files after each translated locale,
 * but only if something was translated: saving still rewrites settings.json,
 * and plugins that don't keep unchanged entries reformat their files, which
 * must not change files in git. Reports success only once the files are
 * written.
 */
export async function translateAndSave(args: {
  project: InlangProject;
  path: string;
}) {
  const save = () =>
    saveProjectToDirectory({
      fs,
      path: args.path,
      project: args.project,
    }).catch((error: unknown) => {
      // as a message: a plugin's stack trace can hold its whole source
      throw new MachineTranslateError(
        `The translations couldn't be saved: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
  const { translated, bundles } = await translateCommandAction({
    ...args,
    save,
    stopOnInterrupt: true,
    lockFile: {
      path: lockPath(args.path),
      reload: () => getInlangProject({ projectPath: args.path }),
    },
  });
  if (translated === 0 && bundles > 0) {
    log.info("No translations were added, so no translation files changed.");
  }
  if (bundles > 0) log.success("Machine translate complete.");
}

/**
 * Whether sign-in uses a code instead of a browser: as asked with
 * `--no-browser`, or where no browser can be shown, as the cloud command
 * decides (CI, pipes, and Linux without a display, as in SSH and containers).
 */
export function signInWithCode(args: {
  browser: boolean;
  isTTY: boolean;
  env: Record<string, string | undefined>;
  platform?: NodeJS.Platform;
}): boolean {
  return !args.browser || !isInteractive(args);
}

/**
 * Translates missing translations into the project. Returns how many were
 * added.
 *
 * The requests of all target locales share the provider's request slots.
 * Each locale is added as soon as all its requests have settled, and `save`
 * is called after each locale that got translations, one save at a time, so a
 * run that is stopped keeps the locales it finished. A provider failure or
 * `signal` stops new requests; the translations that came back, from
 * requests in flight too, are added and saved before it throws. A failed
 * save stops the run.
 *
 * When a translation fails, it still adds those that came back, so that the
 * next run doesn't pay for them again, and throws a `MachineTranslateError`
 * with their number. A bundle gets a new message only with all its
 * translations: half a plural would match nothing. A translation that came
 * back empty or with a placeholder dropped or changed isn't added (see
 * `planBundleTranslation`), and the run throws too. A save that fails after
 * a translation failed or was rejected says so too.
 */
export async function translateCommandAction(args: {
  project: InlangProject;
  provider?: AnyMachineTranslateProvider;
  /** Writes the project's files; called after each translated locale. */
  save?: () => Promise<void>;
  /**
   * Stops the run: no request is sent after it, and the translations that
   * came back, from requests in flight too, are saved before it fails.
   */
  signal?: AbortSignal;
  /** Stops the run as `signal` does on Ctrl+C (SIGINT) or SIGTERM while it translates. */
  stopOnInterrupt?: boolean;
  /**
   * The lock of what each translation was made from (see `TranslationLock`),
   * and how to load the project as it was saved: a translation is recorded
   * as its plugin wrote it, which can differ from what it was given, such as
   * a form moved or an Arabic `zero` read back as `=0`. Without it, no
   * translation is translated again.
   */
  lockFile?: { path: string; reload: () => Promise<InlangProject> };
}): Promise<{ translated: number; bundles: number }> {
  const options = translate.opts();

  const bar = options.nobar
    ? undefined
    : new progessBar.SingleBar(
        {
          clearOnComplete: true,
          format: `🤖 Machine translating | {bar} | {percentage}% | {value}/{total} Translations`,
        },
        progessBar.Presets.shades_grey,
      );
  try {
    // A typo in a committed --provider fails every run, not only one with
    // something to translate.
    parseMachineTranslateProviderName(options.provider, "--provider");
    const settings = await args.project.settings.get();

    const targetLocales: string[] = options.targetLocales
      ? options.targetLocales[0]?.split(",")
      : settings.locales;

    const bundles = await selectBundleNested(args.project.db)
      .selectAll()
      .execute();

    if (bundles.length === 0) {
      log.warn(
        "No message bundles found to translate. Check your project setup with `inlang check`",
      );
      return { translated: 0, bundles: 0 };
    }

    const read = args.lockFile && (await readLock(args.lockFile.path));
    const lockName = args.lockFile && nodePath.basename(args.lockFile.path);
    // not overwritten: a merge conflict in it is resolved by hand
    if (read === "unreadable") {
      log.warn(
        `Couldn't read ${lockName}, so translations whose source message changed weren't translated again. Fix the file, or delete it to start over.`,
      );
    }
    const lock =
      read === "missing"
        ? Object.create(null)
        : read === "unreadable"
          ? undefined
          : read;
    // every locale: writing one can change how another reads back (see
    // `reconcileLock`)
    const lockLocales = [...new Set([...settings.locales, ...targetLocales])];
    const compared = lock
      ? compareWithLock({
          lock,
          bundles,
          sourceLocale: settings.baseLocale,
          locales: lockLocales,
        })
      : undefined;
    let lockChanged = compared?.changed ?? false;
    let lockWritten = false;
    const saveLock = async () => {
      if (!lockChanged) return;
      try {
        await writeLock(args.lockFile!.path, lock!);
      } catch (error) {
        throw new MachineTranslateError(
          `Couldn't write ${lockName}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      lockChanged = false;
      lockWritten = true;
    };
    /** the messages translated again because their source changed */
    const retranslated: Array<{
      locale: string;
      message: { bundle_id: string };
    }> = [];
    /**
     * Says what the run did to the lock, also when it failed partway: the
     * translations saved again, and the lock created, which a later run
     * doesn't say.
     */
    const reportLock = (saved?: string[]) => {
      if (read === "missing" && lockWritten) {
        log.info(
          `Created ${lockName}; commit it. From now on, translations whose source message changed are translated again, and translations edited by hand are kept.`,
        );
      }
      const again = saved
        ? retranslated.filter(({ locale }) => saved.includes(locale))
        : retranslated;
      if (again.length > 0) {
        log.info(
          `Translated ${again.length} ${again.length === 1 ? "message" : "messages"} again whose source changed: ${byLocale(
            again,
          )
            .map(([locale, ids]) => `${locale} (${shortList(ids)})`)
            .join(", ")}.`,
        );
      }
    };
    /** Writes the lock, and says what it did, once the run is done. */
    const finishLock = async () => {
      await saveLock();
      reportLock();
    };
    /** the variants of each message translated again, by message id */
    const replaced = new Map<string, string[]>();
    if (options.updateChanged && compared) {
      const edited = [];
      for (const item of compared.outdated) {
        if (!targetLocales.includes(item.locale)) continue;
        if (item.edited) {
          edited.push(item);
          // reported once per change of the source
          lock![item.locale]![item.message.bundle_id]!.source = item.source;
          lockChanged = true;
          continue;
        }
        // planned as a new message, see `newLocales`
        replaced.set(
          item.message.id,
          item.message.variants.map((variant) => variant.id),
        );
        item.message.variants = [];
      }
      if (edited.length > 0) {
        log.warn(
          [
            "Kept these translations although their source message changed, because they were edited by hand. Check them, or delete them to translate them again:",
            ...byLocale(edited).map(
              ([locale, ids]) => `  ${locale}: ${shortList(ids)}`,
            ),
          ].join("\n"),
        );
      }
    }

    const planBundles = (supportsContext: boolean) => {
      const plans: Array<{ id: string; plan: BundleTranslationPlan }> = [];
      const errors: string[] = [];
      for (const bundle of bundles) {
        const plan = planBundleTranslation({
          bundle,
          sourceLocale: settings.baseLocale,
          targetLocales,
          supportsContext,
        });
        if ("error" in plan) {
          errors.push(plan.error);
          continue;
        }
        plans.push({ id: bundle.id, plan });
      }
      return {
        plans,
        errors,
        missing: plans.flatMap(({ plan }) => plan.missing),
      };
    };

    // Planned as if the provider uses context, as the default one does.
    // Without context, a plural that needs forms the source lacks gets only
    // the source's forms instead of being expanded, and the only forms added
    // beyond the expanded ones are ones the target never selects. So with
    // nothing missing there is nothing worth translating and no provider is
    // resolved: the run doesn't ask to sign in or fail for want of a key.
    let planned = planBundles(true);
    const provider =
      planned.missing.length === 0
        ? undefined
        : (args.provider ??
          (await resolveMachineTranslateProvider({
            env: process.env,
            projectPath: options.project,
            settings,
            // SSH terminals can use the printed sign-in URL without a display.
            interactive: Boolean(
              process.stdin.isTTY && process.stdout.isTTY && !process.env.CI,
            ),
            noBrowser: signInWithCode({
              browser: options.browser,
              isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
              env: process.env,
            }),
            noBrowserRequested: !options.browser,
            provider: options.provider,
          }).catch(async (error: unknown) => {
            // records the sources of the missing translations; a lock that
            // can't be written doesn't hide how to set up a provider
            await saveLock().catch((lockError: Error) =>
              log.warn(lockError.message),
            );
            reportLock();
            throw error;
          })));
    if (provider && !provider.supportsContext) planned = planBundles(false);
    const { plans, missing } = planned;
    if (planned.errors.length > 0) {
      log.warn("Some bundles could not be translated.");
      log.warn(planned.errors.join("\n"));
    }
    /** the locales a new message was created in, by plan */
    const created = new Map<BundleTranslationPlan, Set<string>>();
    // a provider with context writes every form, unless the selectors differ
    // or the target has a select value the source lacks
    const warnPlurals = () =>
      warnAboutPlurals(
        plans,
        created,
        !provider || provider.supportsContext === true,
      );
    // A provider without context finds nothing when only plural forms it
    // can't add are missing.
    if (!provider || missing.length === 0) {
      warnPlurals();
      await finishLock();
      return { translated: 0, bundles: bundles.length };
    }
    if (
      !provider.supportsContext &&
      bundles.some(
        (bundle: { description?: string | null }) => bundle.description,
      )
    ) {
      log.warn(
        "The selected translation provider doesn't use bundle descriptions as context.",
      );
    }

    /** the translations this run wrote, by `lockKey` */
    const written = new Map<
      string,
      {
        saved: boolean;
        fromCurrentSource: boolean;
        /** the hash of the source it was translated from */
        source: string;
        /** the hash of its texts (see `textsHash`) */
        texts: string;
      }
    >();
    let saveAttempted = false;
    // A lock that can't be written stops the run before it translates.
    if (lock) {
      lockChanged = true;
      await saveLock().catch((error: Error) => {
        throw new MachineTranslateError(
          `${error.message}\nNothing was translated.`,
        );
      });
    }
    if ("translateBatch" in provider && provider.supportsSourceCode) {
      const sourceCode = await sourceCodeByBundle({
        projectPath: options.project,
        settings,
      });
      for (const { id, plan } of plans) {
        for (const translation of plan.missing) {
          translation.sourceCode = sourceCode.get(id);
        }
      }
    }
    bar?.start(missing.length, 0);
    /** why translations were rejected, by bundle id, by locale */
    const rejected = new Map<string, Map<string, Set<string>>>();
    const errors = new Set<string>();
    let translated = 0;
    const localeOrder = (locale: string) => targetLocales.indexOf(locale);
    /** why translation stopped so far, without what was saved */
    const failureLines = () => [
      ...errors,
      ...(rejected.size > 0
        ? [
            "Some translations weren't saved: they came back empty, or their placeholders don't match the source's:",
            ...[...rejected]
              .sort(([a], [b]) => localeOrder(a) - localeOrder(b))
              .map(
                ([locale, byId]) =>
                  `  ${locale}: ${[...byId].map(([id, reasons]) => `${id} (${[...reasons].join(", ")})`).join(", ")}`,
              ),
          ]
        : []),
    ];
    /**
     * Carries the lock over the run's save (see `reconcileLock`), loading
     * the project as it was saved.
     */
    const reconcile = async () => {
      // a save can change how any message reads back, also one that filled
      // an edited translation, which isn't in `written`, or that failed
      // partway
      if (!lock || !saveAttempted) return;
      const reloaded = await args.lockFile!.reload();
      try {
        const saved = await selectBundleNested(reloaded.db)
          .selectAll()
          .execute();
        reconcileLock({
          lock,
          before: compared!.hashes,
          after: hashesOf({
            bundles: saved,
            sourceLocale: settings.baseLocale,
            locales: lockLocales,
          }),
          written,
          editedSources: editedSources(bundles, saved, settings.baseLocale),
        });
      } finally {
        await reloaded.close();
      }
      lockChanged = true;
      await saveLock();
    };
    /** Adds a locale's translations to the project; returns how many. */
    const applyLocale = async (
      locale: string,
      translations: Map<MissingTranslation, VariantRow["pattern"]>,
    ) => {
      let translatedInLocale = 0;
      for (const { id, plan } of plans) {
        const ofLocale = plan.missing.filter((t) => t.targetLocale === locale);
        const returned = ofLocale.filter((t) => translations.has(t));
        // a new message gets the locale only with all its translations
        if (
          returned.length === 0 ||
          (returned.length < ofLocale.length && plan.newLocales.has(locale))
        ) {
          continue;
        }
        const bundle = plan.apply(
          new Map(returned.map((t) => [t, translations.get(t)!])),
        );
        translatedInLocale += returned.length;
        // before the write: a failed write still reports the plurals. A
        // rejected translation drops a new message (see `apply`).
        if (plan.newLocales.has(locale) && bundle.rejected.length === 0) {
          created.set(plan, (created.get(plan) ?? new Set()).add(locale));
        }
        // only this locale's message: a later locale's write would otherwise
        // put back the messages of the bundle as planned
        await upsertBundleNested(args.project.db, {
          ...bundle.data,
          messages: bundle.data.messages.filter(
            (message) => message.locale === locale,
          ),
        });
        // variants that got a new id to keep the order of the source
        // message; deleted after the write, so that nothing is lost if it
        // fails
        if (bundle.replacedVariantIds?.length) {
          await args.project.db
            .deleteFrom("inlang_variant")
            .where("id", "in", bundle.replacedVariantIds)
            .execute();
        }
        // a whole BundleNested, as `apply` copies it
        const message = bundle.data.messages.find(
          (m) => m.locale === locale,
        ) as BundleNested["messages"][number] | undefined;
        if (message?.variants.length) {
          // the old translation of a message translated again; kept, like
          // the message, if a translation was rejected
          const old = replaced.get(message.id);
          if (old) retranslated.push({ locale, message });
          if (old?.length) {
            await args.project.db
              .deleteFrom("inlang_variant")
              .where("id", "in", old)
              .execute();
          }
          // a translation edited by a person stays edited
          // and only if a form of it was written, not all rejected
          if (
            lock &&
            !compared!.edited.has(message.id) &&
            returned.length > bundle.rejected.length
          ) {
            const original = bundles.find((b: BundleNested) => b.id === id)!;
            const before = compared!.hashes.get(lockKey(locale, id));
            const entry = lock[locale]?.[id];
            // unless it filled an outdated translation, not a missing one
            const fromCurrentSource =
              !entry?.target || Boolean(old) || entry.source === before?.source;
            written.set(lockKey(locale, id), {
              saved: false,
              fromCurrentSource,
              source: fromCurrentSource
                ? sourceHash(original, settings.baseLocale)
                : entry.source,
              texts: textsHash(message),
            });
          }
        }
        for (const { reasons } of bundle.rejected) {
          const byId = rejected.get(locale) ?? new Map<string, Set<string>>();
          const bundleReasons = byId.get(bundle.data.id!) ?? new Set();
          for (const reason of reasons) bundleReasons.add(reason);
          rejected.set(locale, byId.set(bundle.data.id!, bundleReasons));
          translatedInLocale--;
        }
      }
      return translatedInLocale;
    };

    // The requests of all locales share the provider's request slots, and
    // each locale is added and saved as soon as all its requests have
    // settled, one locale at a time: a run that is stopped, or whose provider
    // fails, keeps every locale it finished.
    const locales = [...new Set(missing.map((t) => t.targetLocale))];
    const done = new Set<string>();
    /** Stops new requests when a save fails, or when the run is stopped. */
    const stop = new AbortController();
    let stopped = false;
    const abort = () => {
      stopped = true;
      stop.abort();
    };
    if (args.signal?.aborted) abort();
    args.signal?.addEventListener("abort", abort, { once: true });
    // Ctrl+C saves what came back; a second one quits without saving it.
    const interrupt = () => {
      if (stop.signal.aborted) process.exit(130);
      bar?.stop();
      log.warn(
        "Stopping: saving the translations that came back. Press Ctrl+C again to quit without saving them.",
      );
      abort();
    };
    if (args.stopOnInterrupt) {
      process.on("SIGINT", interrupt);
      process.on("SIGTERM", interrupt);
    }
    let saveError: Error | undefined;
    /** the locales whose translations a save wrote */
    const saved: string[] = [];
    let saving = Promise.resolve();
    const finish = (
      locale: string,
      translations: Map<MissingTranslation, VariantRow["pattern"]>,
    ) => {
      if (done.has(locale)) return;
      done.add(locale);
      saving = saving.then(async () => {
        if (saveError) return;
        try {
          const translatedInLocale = await applyLocale(locale, translations);
          translated += translatedInLocale;
          if (translatedInLocale > 0) {
            saveAttempted = true;
            await args.save?.();
            saved.push(locale);
            // Until `reconcile` hashes them as saved, the translations get
            // their source and no hash of their own. `saved` says the run
            // wrote them, so a blank isn't mistaken for a placeholder, and a
            // run that is killed leaves them up to date, not edited (see
            // `compareWithLock`).
            for (const [key, translation] of written) {
              const [keyLocale, id] = key.split("\0") as [string, string];
              if (keyLocale !== locale) continue;
              translation.saved = true;
              (lock![locale] ??= Object.create(null))[id] = {
                source: translation.source,
                target: "",
                saved: true,
              };
              lockChanged = true;
            }
            await saveLock();
          }
        } catch (error) {
          saveError = error as Error;
          stop.abort();
        }
      });
    };
    try {
      const result = await translateMissing({
        provider,
        sourceLocale: settings.baseLocale,
        missing,
        onProgress: (count) => bar?.increment(count),
        onLocaleDone: finish,
        signal: stop.signal,
      });
      if (!result.ok) errors.add(result.error);
      // what came back for the locales a failure or a stop cut short
      for (const locale of locales) finish(locale, result.translations);
      await saving;
    } finally {
      args.signal?.removeEventListener("abort", abort);
      process.off("SIGINT", interrupt);
      process.off("SIGTERM", interrupt);
      bar?.stop();
      // However the run ends, so that a failed write doesn't lose them.
      warnPlurals();
    }
    await reconcile().catch((error: unknown) =>
      errors.add(
        error instanceof MachineTranslateError
          ? error.message
          : `Couldn't record the translations in ${lockName}: ${error instanceof Error ? error.message : String(error)}`,
      ),
    );
    if (saveError) {
      // a failed save mustn't hide why translation stopped, nor what is on
      // disk already
      const savedLine =
        saved.length > 0
          ? `Saved before that: ${shortList(saved)}. Run again to translate the rest.`
          : undefined;
      // a lock that failed to write fails again in `reconcile`
      const lines = [...new Set([...failureLines(), saveError.message])];
      if (savedLine) lines.push(savedLine);
      reportLock(saved);
      throw lines.length > 1
        ? new MachineTranslateError(lines.join("\n"))
        : saveError;
    }
    if (stopped) errors.add("Machine translation was stopped.");

    const lines = failureLines();
    if (lines.length > 0) {
      if (translated > 0) {
        lines.push(
          `Saved the ${translated} ${translated === 1 ? "translation" : "translations"} that came back${rejected.size > 0 ? " intact" : ""}. Run again to translate the rest.`,
        );
      }
      reportLock(saved);
      throw new MachineTranslateError(lines.join("\n"), translated);
    }
    await finishLock();
    return { translated, bundles: bundles.length };
  } catch (error) {
    bar?.stop();
    throw error;
  }
}

/**
 * Warns about the plurals of each bundle (see `PluralReport`), but not about a
 * new message that wasn't created, because one of its translations failed or
 * was rejected, or its locale wasn't reached: the next run translates it
 * whole.
 */
function warnAboutPlurals(
  plans: Array<{ id: string; plan: BundleTranslationPlan }>,
  created: Map<BundleTranslationPlan, Set<string>>,
  supportsContext: boolean,
): void {
  const reported = (plan: BundleTranslationPlan, locale: string) =>
    !plan.newLocales.has(locale) || Boolean(created.get(plan)?.has(locale));
  /** bundle ids and the plural categories they lack, by locale */
  const incomplete = new Map<
    string,
    { ids: string[]; categories: Set<string> }
  >();
  /** bundle ids whose message has other selectors than the source's, by locale */
  const differentSelectors = new Map<string, string[]>();
  const unknownPluralRules = new Set<string>();
  for (const { id, plan } of plans) {
    for (const { locale, categories } of plan.incompletePlurals) {
      if (!reported(plan, locale)) continue;
      const entry = incomplete.get(locale) ?? {
        ids: [],
        categories: new Set(),
      };
      entry.ids.push(id);
      for (const category of categories) entry.categories.add(category);
      incomplete.set(locale, entry);
    }
    for (const locale of plan.differentSelectors) {
      differentSelectors.set(locale, [
        ...(differentSelectors.get(locale) ?? []),
        id,
      ]);
    }
    for (const locale of plan.unknownPluralRules) {
      if (reported(plan, locale)) unknownPluralRules.add(locale);
    }
  }

  if (incomplete.size > 0) {
    log.warn(
      [
        "Some plurals lack forms their language needs; add them by hand:",
        ...[...incomplete].map(
          ([locale, { ids, categories }]) =>
            `  ${locale} (${[...categories].join(", ")}): ${shortList(ids)}`,
        ),
        "Until then, whether those numbers fall back to another form depends on the message format: i18next, for example, shows the message key.",
        ...(supportsContext
          ? []
          : [
              `General Translation writes every form a language needs: ${GT_SETUP_URL}`,
            ]),
      ].join("\n"),
    );
  }
  if (differentSelectors.size > 0) {
    log.warn(
      [
        "Some translations choose their forms by other selectors than the source, such as none or no exact number, so the source's forms can't be added to them; translate them by hand:",
        ...[...differentSelectors].map(
          ([locale, ids]) => `  ${locale}: ${shortList(ids)}`,
        ),
      ].join("\n"),
    );
  }
  if (unknownPluralRules.size > 0) {
    log.warn(
      `Plural rules unknown for ${[...unknownPluralRules].join(", ")}; copied the source's forms.`,
    );
  }
}

/** The bundle ids of `translations`, by locale. */
function byLocale(
  translations: Array<{ locale: string; message: { bundle_id: string } }>,
): Array<[string, string[]]> {
  const result = new Map<string, string[]>();
  for (const { locale, message } of translations) {
    result.set(locale, [...(result.get(locale) ?? []), message.bundle_id]);
  }
  return [...result];
}

/** The first ids, and how many more there are: a project can have thousands. */
function shortList(ids: string[], shown = 5): string {
  return ids.length <= shown
    ? ids.join(", ")
    : `${ids.slice(0, shown).join(", ")}, … and ${ids.length - shown} more`;
}
