import { afterEach, beforeEach, test, expect, vi } from "vitest";
import {
  signInWithCode,
  translate,
  translateAndSave,
  translateCommandAction,
} from "./translate.js";
import { log } from "../../utilities/log.js";
import {
  CODING_AGENT_ENV,
  MachineTranslateError,
} from "./providers/resolveProvider.js";
import type {
  BatchMachineTranslateProvider,
  TranslateBatchArgs,
  TranslateBatchResult,
  TranslateFailure,
  TranslateTextResult,
} from "./providers/types.js";
import {
  createDemosjarcoTranslateProvider,
  retryWait,
  SERVICE_UNAVAILABLE_ERROR,
} from "./providers/demosjarco.js";
import fs from "node:fs";
import os from "node:os";
import nodePath from "node:path";
import { createRequire } from "node:module";
import progressBar from "cli-progress";
import {
  insertBundleNested,
  loadProjectFromDirectory,
  loadProjectInMemory,
  newProject,
  saveProjectToDirectory,
  selectBundleNested,
  type NewBundleNested,
} from "@inlang/sdk";
import { sourceHash } from "./translationLock.js";

const BYOK_URL = "https://inlang.com/m/2qj2w8pu/app-inlang-cli/byok";

let providerDirectory: string;
beforeEach(() => {
  providerDirectory = fs.mkdtempSync(
    nodePath.join(os.tmpdir(), "inlang-command-env-"),
  );
  const opts = translate.opts.bind(translate);
  vi.spyOn(translate, "opts").mockImplementation(() => {
    const options = opts();
    return {
      ...options,
      project:
        options.project ?? nodePath.join(providerDirectory, "project.inlang"),
    };
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  fs.rmSync(providerDirectory, { recursive: true, force: true });
});

test("skipping the retry waits leaves other timers alone (Lix's close watchdog is 5000 ms)", async () => {
  skipRetryDelay();
  let fired = false;
  const timer = setTimeout(() => (fired = true), 5_000);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(fired).toBe(false);
  clearTimeout(timer);
});

function unavailableResponse() {
  return new Response(null, {
    status: 503,
    statusText: "Service Unavailable",
  });
}

/** Skips the provider's retry waits so retries don't slow the test down; other timers keep their delays. */
function skipRetryDelay() {
  vi.spyOn(retryWait, "sleep").mockResolvedValue();
}

function textBundle(id: string, text: string): NewBundleNested {
  return {
    id,
    messages: [
      {
        id: `${id}_en`,
        bundle_id: id,
        locale: "en",
        variants: [
          {
            id: `${id}_en`,
            message_id: `${id}_en`,
            pattern: [{ type: "text" as const, value: text }],
          },
        ],
      },
    ],
  };
}

test("fails with a non-zero-triggering error when the fallback service is completely unavailable", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  skipRetryDelay();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async () => unavailableResponse()),
  );

  const project = await loadProjectInMemory({
    blob: await newProject({
      settings: {
        baseLocale: "en",
        locales: ["en", "de"],
      },
    }),
  });

  await insertBundleNested(project.db, {
    id: "mock",
    messages: [
      {
        id: "mock_en",
        bundle_id: "mock",
        locale: "en",
        variants: [
          {
            id: "mock_en",
            message_id: "mock_en",
            pattern: [{ type: "text", value: "Hello World" }],
          },
        ],
      },
    ],
  });

  await expect(translateCommandAction({ project })).rejects.toThrow(
    "translate.demosjarco.dev is not available",
  );
});

test.runIf(process.env.INLANG_GOOGLE_TRANSLATE_API_KEY)(
  "should tanslate the missing languages",
  async () => {
    vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "google");

    const project = await loadProjectInMemory({
      blob: await newProject({
        settings: {
          baseLocale: "en",
          locales: ["en", "de"],
        },
      }),
    });

    await insertBundleNested(project.db, {
      id: "mock",
      messages: [
        {
          id: "mock_en",
          bundle_id: "mock",
          locale: "en",
          variants: [
            {
              id: "mock_en",
              message_id: "mock_en",
              pattern: [{ type: "text", value: "Hello World" }],
            },
          ],
        },
      ],
    });

    await translateCommandAction({ project });

    const bundles = await selectBundleNested(project.db).execute();
    const messages = bundles[0]?.messages;
    const variants = messages?.flatMap((m) => m.variants);

    expect(bundles.length).toBe(1);
    expect(messages?.length).toBe(2);
    expect(variants?.length).toBe(2);

    expect(bundles[0]?.id).toBe("mock");
    expect(messages?.find((m) => m.locale === "en")).toBeDefined();
    expect(messages?.find((m) => m.locale === "de")).toBeDefined();
    expect(variants).toStrictEqual([
      expect.objectContaining({
        pattern: [
          {
            type: "text",
            value: "Hello World",
          },
        ],
      }),
      expect.objectContaining({
        pattern: [
          {
            type: "text",
            value: "Hallo Welt",
          },
        ],
      }),
    ]);
  },
  { timeout: 10000 },
);

test.runIf(process.env.INLANG_DEEPL_API_KEY)(
  "should translate missing languages with DeepL",
  async () => {
    vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "deepl");

    const project = await loadProjectInMemory({
      blob: await newProject({
        settings: {
          baseLocale: "en",
          locales: ["en", "de"],
        },
      }),
    });

    await insertBundleNested(project.db, {
      id: "mock",
      messages: [
        {
          id: "mock_en",
          bundle_id: "mock",
          locale: "en",
          variants: [
            {
              id: "mock_en",
              message_id: "mock_en",
              pattern: [{ type: "text", value: "Hello World" }],
            },
          ],
        },
      ],
    });

    await translateCommandAction({ project });

    const bundles = await selectBundleNested(project.db).execute();
    const messages = bundles[0]?.messages;
    const variants = messages?.flatMap((m) => m.variants);

    expect(bundles.length).toBe(1);
    expect(messages?.length).toBe(2);
    expect(variants?.length).toBe(2);

    expect(bundles[0]?.id).toBe("mock");
    expect(messages?.find((m) => m.locale === "en")).toBeDefined();
    expect(messages?.find((m) => m.locale === "de")).toBeDefined();
    expect(variants).toStrictEqual([
      expect.objectContaining({
        pattern: [
          {
            type: "text",
            value: "Hello World",
          },
        ],
      }),
      expect.objectContaining({
        pattern: [
          {
            type: "text",
            value: "Hallo Welt",
          },
        ],
      }),
    ]);
  },
  { timeout: 10000 },
);

/** A project on disk with the message-format plugin, or i18next's, and a message file per locale. */
async function projectOnDisk(
  messages: Record<string, string>,
  plugin: "message-format" | "i18next" = "message-format",
) {
  const root = fs.mkdtempSync(nodePath.join(os.tmpdir(), "inlang-translate-"));
  const path = nodePath.join(root, "project.inlang");
  fs.mkdirSync(nodePath.join(path, "plugins"), { recursive: true });
  fs.copyFileSync(
    createRequire(import.meta.url).resolve(`@inlang/plugin-${plugin}`),
    nodePath.join(path, `plugins/${plugin}.js`),
  );
  fs.writeFileSync(
    nodePath.join(path, "settings.json"),
    JSON.stringify({
      baseLocale: "en",
      locales: Object.keys(messages),
      modules: [`./project.inlang/plugins/${plugin}.js`],
      [plugin === "i18next"
        ? "plugin.inlang.i18next"
        : "plugin.inlang.messageFormat"]: {
        pathPattern: "./messages/{locale}.json",
      },
    }),
  );
  fs.mkdirSync(nodePath.join(root, "messages"));
  for (const [locale, content] of Object.entries(messages))
    fs.writeFileSync(nodePath.join(root, `messages/${locale}.json`), content);
  const project = await loadProjectFromDirectory({ path, fs });
  const read = (locale: string) =>
    fs.readFileSync(nodePath.join(root, `messages/${locale}.json`), "utf8");
  return {
    project,
    path,
    read,
    cleanup: async () => {
      await project.close();
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
}

test("doesn't rewrite translation files when nothing was translated", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  // formatting the exporter wouldn't reproduce: key order, spacing, no trailing newline
  const en = `{"zeta": "Zeta",   "alpha": "Alpha"}`;
  const de = `{\n    "alpha": "Alpha (de)",\n    "zeta": "Zeta (de)"\n}`;
  const { project, path, read, cleanup } = await projectOnDisk({ en, de });
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const success = vi.spyOn(log, "success");
  try {
    await translateAndSave({ project, path });
    expect(fetch).not.toHaveBeenCalled();
    expect(read("en")).toBe(en);
    expect(read("de")).toBe(de);
    expect(success).toHaveBeenCalledTimes(1);
  } finally {
    await cleanup();
  }
});

test("writes the translation files when something was translated", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { project, path, read, cleanup } = await projectOnDisk({
    en: `{"alpha": "Alpha", "zeta": "Zeta"}`,
    de: `{"alpha": "Alpha (de)"}`,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (url: string) => {
      const query = new URL(url).searchParams;
      return Response.json({
        data: {
          translations: [
            { translatedText: `${query.get("q")} (${query.get("target")})` },
          ],
        },
      });
    }),
  );
  try {
    await translateAndSave({ project, path });
    expect(JSON.parse(read("de"))).toMatchObject({
      alpha: "Alpha (de)",
      zeta: "Zeta (de)",
    });
  } finally {
    await cleanup();
  }
});

test("only the translated messages change in the translation files", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  // formatting the exporter wouldn't reproduce: key order, spacing, escapes,
  // no $schema, no trailing newline
  const en = `{"zeta": "Zeta",   "alpha": "Alpha", "beta": "Beta"}`;
  const de = `{\n    "zeta": "Zeta (de)",\n    "alpha":"Caf\\u00e9"\n}`;
  const { project, path, read, cleanup } = await projectOnDisk({ en, de });
  const fetch = vi.fn().mockImplementation(async (url: string) => {
    const query = new URL(url).searchParams;
    return Response.json({
      data: {
        translations: [
          { translatedText: `${query.get("q")} (${query.get("target")})` },
        ],
      },
    });
  });
  stubTranslationFetch(fetch);
  try {
    await translateAndSave({ project, path });
    // only beta was translated
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(new URL(fetch.mock.calls[0]![0]).searchParams.get("q")).toBe("Beta");
    expect(read("en")).toBe(en);
    expect(read("de")).toBe(
      `{\n    "zeta": "Zeta (de)",\n    "alpha":"Caf\\u00e9",\n    "beta":"Beta (de)"\n}`,
    );
  } finally {
    await cleanup();
  }
});

test("an edit to the source file while translating survives the saves", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { project, path, read, cleanup } = await projectOnDisk({
    en: `{"alpha": "Alpha"}`,
    de: `{}`,
    fr: `{}`,
  });
  // e.g. a developer saving en.json while a dev server translates in the background
  const edited = `{"alpha": "Alpha!", "beta": "Beta"}`;
  stubTranslationFetch(async (url: string) => {
    fs.writeFileSync(nodePath.join(path, "../messages/en.json"), edited);
    const query = new URL(url).searchParams;
    return Response.json({
      data: {
        translations: [
          { translatedText: `${query.get("q")} (${query.get("target")})` },
        ],
      },
    });
  });
  try {
    await translateAndSave({ project, path });
    expect(read("en")).toBe(edited);
    expect(JSON.parse(read("de"))).toMatchObject({ alpha: "Alpha (de)" });
    expect(JSON.parse(read("fr"))).toMatchObject({ alpha: "Alpha (fr)" });
  } finally {
    await cleanup();
  }
});

test("a source edited on disk while translating is translated again by the next run", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { path, read, cleanup } = await projectOnDisk({
    en: `{"alpha": "Alpha"}`,
    de: `{}`,
  });
  const en = nodePath.join(path, "../messages/en.json");
  stubTranslationFetch(async (url: string) => {
    // the edit survives the save, as it doesn't change en.json
    fs.writeFileSync(en, `{"alpha": "Alpha!"}`);
    const query = new URL(url).searchParams;
    return Response.json({
      data: {
        translations: [
          { translatedText: `${query.get("q")} (${query.get("target")})` },
        ],
      },
    });
  });
  try {
    await translateFromDisk(path);
    expect(JSON.parse(read("de")).alpha).toBe("Alpha (de)");
    stubEchoTranslation();
    await translateFromDisk(path);
    expect(JSON.parse(read("de")).alpha).toBe("Alpha! (de)");
  } finally {
    await cleanup();
  }
});

test("a source whose plural texts are swapped on disk while translating is translated again by the next run", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const en = (one: string, other: string) =>
    JSON.stringify({
      items: [
        {
          declarations: ["input count", "local countPlural = count: plural"],
          selectors: ["countPlural"],
          match: { "countPlural=one": one, "countPlural=*": other },
        },
      ],
    });
  const { path, read, cleanup } = await projectOnDisk({
    en: en("One", "Many"),
    de: `{}`,
  });
  const translated = () =>
    JSON.parse(read("de")).items[0].match as Record<string, string>;
  stubTranslationFetch(async (url: string) => {
    // the same texts, for other forms
    fs.writeFileSync(
      nodePath.join(path, "../messages/en.json"),
      en("Many", "One"),
    );
    const query = new URL(url).searchParams;
    return Response.json({
      data: {
        translations: [
          { translatedText: `${query.get("q")} (${query.get("target")})` },
        ],
      },
    });
  });
  try {
    await translateFromDisk(path);
    expect(translated()["countPlural=one"]).toBe("One (de)");
    stubEchoTranslation();
    await translateFromDisk(path);
    expect(translated()["countPlural=one"]).toBe("Many (de)");
  } finally {
    await cleanup();
  }
});

test("a translation edited on disk while another locale is translated stays edited", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { path, read, cleanup } = await projectOnDisk({
    en: `{"alpha": "Alpha", "beta": "Beta"}`,
    de: `{"alpha": "Alpha (de)"}`,
    fr: `{"alpha": "Alpha (fr)", "beta": "Beta (fr)"}`,
  });
  const root = nodePath.dirname(path);
  const fr = `{"alpha": "Mon Alpha", "beta": "Beta (fr)"}`;
  stubTranslationFetch(async (url: string) => {
    // the edit survives the save, which only changes de.json
    fs.writeFileSync(nodePath.join(root, "messages/fr.json"), fr);
    const query = new URL(url).searchParams;
    return Response.json({
      data: {
        translations: [
          { translatedText: `${query.get("q")} (${query.get("target")})` },
        ],
      },
    });
  });
  try {
    await translateFromDisk(path);
    expect(read("fr")).toBe(fr);
    // a changed source doesn't replace the edited translation
    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      `{"alpha": "Alpha 2", "beta": "Beta"}`,
    );
    stubEchoTranslation();
    await translateFromDisk(path);
    expect(JSON.parse(read("fr")).alpha).toBe("Mon Alpha");
    expect(JSON.parse(read("de")).alpha).toBe("Alpha 2 (de)");
  } finally {
    await cleanup();
  }
});

const realFetch = globalThis.fetch;

/**
 * Stubs `fetch` with `translate` for translation requests. A project loads
 * its plugin modules with the real one: the command loads the project again
 * after saving, to record the translations as the plugin wrote them.
 */
function stubTranslationFetch(
  translate: (url: string, init?: RequestInit) => Promise<Response>,
) {
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
    url.startsWith("http") ? translate(url, init) : realFetch(url, init),
  );
}

/**
 * Translates each text to `<text> *` through General Translation, which
 * writes every plural form a language needs. Returns the texts it got.
 */
function stubGtTranslation(
  /** called before a locale's texts are answered */
  beforeAnswer?: (targetLocale: string) => Promise<void>,
) {
  clearProviderEnv();
  vi.stubEnv("GT_API_KEY", "gt-key");
  const sources: string[] = [];
  stubTranslationFetch(async (_, init) => {
    const { requests, targetLocale } = JSON.parse(String(init!.body));
    await beforeAnswer?.(targetLocale);
    return Response.json(
      Object.fromEntries(
        Object.entries<{ source: string }>(requests).map(([key, request]) => {
          sources.push(request.source);
          return [key, { success: true, translation: `${request.source} *` }];
        }),
      ),
    );
  });
  return sources;
}

/**
 * Translates each text to `<text> (<target>)`, through the fallback service.
 * Returns the texts it translated.
 */
function stubEchoTranslation() {
  const texts: string[] = [];
  stubTranslationFetch(async (url: string) => {
    const query = new URL(url).searchParams;
    texts.push(query.get("q")!);
    return Response.json({
      data: {
        translations: [
          { translatedText: `${query.get("q")} (${query.get("target")})` },
        ],
      },
    });
  });
  return texts;
}

/** Runs `translateAndSave` on a fresh load of the project, as the command does. */
async function translateFromDisk(
  path: string,
  options: { updateChanged?: boolean; targetLocales?: string[] } = {},
) {
  vi.spyOn(translate, "opts").mockReturnValue({
    ...translate.opts(),
    updateChanged: true,
    targetLocales: undefined,
    ...options,
  });
  const project = await loadProjectFromDirectory({ path, fs });
  try {
    await translateAndSave({ project, path });
  } finally {
    await project.close();
  }
}

test.each(["message-format", "i18next"] as const)(
  "with %s, a changed source message is translated again, and only that one",
  async (plugin) => {
    vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
    const en = (greeting: string, noun = "item") =>
      plugin === "i18next"
        ? `{"greeting": "${greeting}", "items_one": "{{count}} ${noun}", "items_other": "{{count}} ${noun}s"}`
        : `{"greeting": "${greeting}", "count": "You have {count} ${noun}s"}`;
    const { path, read, cleanup } = await projectOnDisk(
      { en: en("Hello"), de: `{}` },
      plugin,
    );
    const root = nodePath.dirname(path);
    const texts = stubEchoTranslation();
    const info = vi.spyOn(log, "info");
    try {
      await translateFromDisk(path);
      expect(info).toHaveBeenCalledWith(
        expect.stringContaining(
          "Created project.translations.lock.json; commit it.",
        ),
      );

      fs.writeFileSync(nodePath.join(root, "messages/en.json"), en("Hi"));
      texts.length = 0;
      info.mockClear();
      await translateFromDisk(path, { updateChanged: false });
      expect(texts).toEqual([]);

      await translateFromDisk(path);
      // the other messages, written and read back by the plugin, aren't
      // taken for edited or outdated ones
      expect(texts).toEqual(["Hi"]);
      expect(JSON.parse(read("de")).greeting).toBe("Hi (de)");
      expect(info).toHaveBeenCalledWith(
        "Translated 1 message again whose source changed: de (greeting).",
      );

      texts.length = 0;
      await translateFromDisk(path);
      expect(texts).toEqual([]);

      // the plural the first run wrote is read back with its forms in the
      // same order, so it isn't taken for an edited one
      const warn = vi.spyOn(log, "warn");
      fs.writeFileSync(
        nodePath.join(root, "messages/en.json"),
        en("Hi", "thing"),
      );
      await translateFromDisk(path);
      expect(texts.length).toBeGreaterThan(0);
      expect(warn).not.toHaveBeenCalledWith(
        expect.stringContaining("Kept these translations"),
      );
      expect(read("de")).toContain("thing");
    } finally {
      await cleanup();
    }
  },
);

test("a translation the plugin writes with its selectors in another order isn't taken for an edited one", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const en = (text: string) =>
    JSON.stringify({
      greet: [
        {
          declarations: ["input z", "input a"],
          selectors: ["z", "a"],
          match: { "z=x, a=y": text, "z=*, a=*": "Other" },
        },
      ],
    });
  const { path, read, cleanup } = await projectOnDisk({
    en: en("XY"),
    de: `{}`,
  });
  const texts = stubEchoTranslation();
  const warn = vi.spyOn(log, "warn");
  try {
    await translateFromDisk(path);
    fs.writeFileSync(
      nodePath.join(nodePath.dirname(path), "messages/en.json"),
      en("XY!"),
    );
    await translateFromDisk(path);
    expect(texts).toContain("XY!");
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining("Kept these translations"),
    );
    expect(read("de")).toContain("XY! (de)");
  } finally {
    await cleanup();
  }
});

test("the order of overlapping forms is part of a message: reordered in the source it is translated again, by hand it is an edit", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  // a formal "male" selects the first of the two forms
  const message = (forms: Array<[string, string]>) =>
    JSON.stringify({
      greet: [
        {
          declarations: ["input gender", "input tone"],
          selectors: ["gender", "tone"],
          match: Object.fromEntries([...forms, ["gender=*, tone=*", "Hello"]]),
        },
      ],
    });
  const male: [string, string] = ["gender=male, tone=*", "Hi sir"];
  const formal: [string, string] = ["gender=*, tone=formal", "Good day"];
  const { path, read, cleanup } = await projectOnDisk({
    en: message([male, formal]),
    de: `{}`,
  });
  const root = nodePath.dirname(path);
  const texts = stubEchoTranslation();
  const warn = vi.spyOn(log, "warn");
  try {
    await translateFromDisk(path);
    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      message([formal, male]),
    );
    texts.length = 0;
    await translateFromDisk(path);
    expect(texts).toContain("Hi sir");

    // by hand, it is an edit
    const de = JSON.parse(read("de"));
    const match = de.greet[0].match;
    const [first, second, ...rest] = Object.keys(match);
    de.greet[0].match = Object.fromEntries(
      [second!, first!, ...rest].map((key) => [key, match[key]]),
    );
    fs.writeFileSync(
      nodePath.join(root, "messages/de.json"),
      JSON.stringify(de),
    );
    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      message([formal, ["gender=male, tone=*", "Hi, sir"]]),
    );
    await translateFromDisk(path);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("Kept these translations"),
    );
  } finally {
    await cleanup();
  }
});

test("an edit to a declaration only the translation uses is an edit", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const de = (greeting: string) =>
    JSON.stringify({
      greet: [
        {
          declarations: [`local greeting = "${greeting}"`],
          selectors: [],
          match: { "": "{greeting} Welt" },
        },
      ],
    });
  const { path, read, cleanup } = await projectOnDisk({
    en: `{"greet": "Hello world"}`,
    de: de("Hallo"),
  });
  const root = nodePath.dirname(path);
  stubEchoTranslation();
  const warn = vi.spyOn(log, "warn");
  try {
    await translateFromDisk(path);
    fs.writeFileSync(nodePath.join(root, "messages/de.json"), de("Servus"));
    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      `{"greet": "Hi world"}`,
    );
    await translateFromDisk(path);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("Kept these translations"),
    );
    expect(read("de")).toContain("Servus");
  } finally {
    await cleanup();
  }
});

test("a plural whose forms the plugin reorders on saving isn't taken for an edited one", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  // French `one` selects 0, so the plugin writes `0` before it
  const en = (one: string) =>
    JSON.stringify({
      items: [
        {
          declarations: ["input count", "local countPlural = count: plural"],
          selectors: ["countPlural"],
          match: {
            "countPlural=one": one,
            "countPlural=0": "No items",
            "countPlural=*": "{count} items",
          },
        },
      ],
    });
  const { path, read, cleanup } = await projectOnDisk({
    en: en("One item"),
    fr: `{}`,
  });
  const texts = stubEchoTranslation();
  const warn = vi.spyOn(log, "warn");
  try {
    await translateFromDisk(path);
    fs.writeFileSync(
      nodePath.join(nodePath.dirname(path), "messages/en.json"),
      en("One thing"),
    );
    texts.length = 0;
    await translateFromDisk(path);
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining("Kept these translations"),
    );
    expect(texts).toContain("One thing");
    expect(read("fr")).toContain("One thing (fr)");
  } finally {
    await cleanup();
  }
});

test("an i18next Arabic plural, whose zero form the plugin reads back as =0, isn't taken for an edited one", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const en = (one: string) =>
    JSON.stringify({
      items_zero: "No items",
      items_one: one,
      items_other: "{{count}} items",
    });
  const { path, read, cleanup } = await projectOnDisk(
    { en: en("One item"), ar: `{}` },
    "i18next",
  );
  const texts = stubEchoTranslation();
  const warn = vi.spyOn(log, "warn");
  try {
    await translateFromDisk(path);
    fs.writeFileSync(
      nodePath.join(nodePath.dirname(path), "messages/en.json"),
      en("One thing"),
    );
    texts.length = 0;
    await translateFromDisk(path);
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining("Kept these translations"),
    );
    expect(texts).toContain("One thing");
    expect(read("ar")).toContain("One thing (ar)");
  } finally {
    await cleanup();
  }
});

test("an i18next zero form added to the source doesn't make the other locales look edited", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { path, read, cleanup } = await projectOnDisk(
    {
      en: `{"items_one": "One item", "items_other": "{{count}} items"}`,
      de: `{}`,
    },
    "i18next",
  );
  const texts = stubEchoTranslation();
  const warn = vi.spyOn(log, "warn");
  try {
    await translateFromDisk(path);
    // every locale now reads back with a `count` selector, de.json untouched
    fs.writeFileSync(
      nodePath.join(nodePath.dirname(path), "messages/en.json"),
      `{"items_zero": "No products", "items_one": "One product", "items_other": "{{count}} products"}`,
    );
    texts.length = 0;
    await translateFromDisk(path);
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining("Kept these translations"),
    );
    expect(texts).toContain("One product");
    expect(JSON.parse(read("de")).items_one).toBe("One product (de)");
  } finally {
    await cleanup();
  }
});

test("an i18next context form added to a translation doesn't make the source look changed", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { path, read, cleanup } = await projectOnDisk(
    { en: `{"friend": "A friend"}`, de: `{}`, fr: `{}` },
    "i18next",
  );
  const texts = stubEchoTranslation();
  const warn = vi.spyOn(log, "warn");
  try {
    await translateFromDisk(path);
    // every locale now reads back with a `context` selector, en.json untouched
    fs.writeFileSync(
      nodePath.join(nodePath.dirname(path), "messages/de.json"),
      `{"friend": "A friend (de)", "friend_male": "Ein Freund"}`,
    );
    texts.length = 0;
    await translateFromDisk(path);
    expect(texts).toEqual([]);
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining("Kept these translations"),
    );
    expect(JSON.parse(read("fr")).friend).toBe("A friend (fr)");
    expect(JSON.parse(read("de")).friend_male).toBe("Ein Freund");
  } finally {
    await cleanup();
  }
});

test("a translation that fails keeps its entry, so the next run translates it again", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { path, read, cleanup } = await projectOnDisk({
    en: `{"greeting": "Hello"}`,
    de: `{"greeting": "Hallo"}`,
  });
  try {
    stubEchoTranslation();
    await translateFromDisk(path);
    fs.writeFileSync(
      nodePath.join(nodePath.dirname(path), "messages/en.json"),
      `{"greeting": "Hi"}`,
    );
    stubTranslationFetch(async () => new Response(null, { status: 400 }));
    await expect(translateFromDisk(path)).rejects.toThrow();
    expect(JSON.parse(read("de")).greeting).toBe("Hallo");

    const texts = stubEchoTranslation();
    await translateFromDisk(path);
    expect(texts).toEqual(["Hi"]);
  } finally {
    await cleanup();
  }
});

test("translating one locale doesn't make the others, or the source, look changed when they read back differently", async () => {
  // General Translation writes every form Arabic needs, `zero` too, which
  // changes how i18next reads back the plural of every locale
  const sources = stubGtTranslation();
  const en = (one: string) =>
    JSON.stringify({ items_one: one, items_other: "{{count}} items" });
  const { path, read, cleanup } = await projectOnDisk(
    { en: en("One item"), de: `{}`, ar: `{}` },
    "i18next",
  );
  const warn = vi.spyOn(log, "warn");
  try {
    await translateFromDisk(path, { targetLocales: ["de"] });
    await translateFromDisk(path, { targetLocales: ["ar"] });
    sources.length = 0;
    await translateFromDisk(path);
    expect(sources).toEqual([]);

    fs.writeFileSync(
      nodePath.join(nodePath.dirname(path), "messages/en.json"),
      en("One thing"),
    );
    await translateFromDisk(path);
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining("Kept these translations"),
    );
    expect(read("de")).toContain("One thing *");
  } finally {
    await cleanup();
  }
});

test("filling a translation edited by hand keeps the others' entries in step with how they read back", async () => {
  stubGtTranslation();
  const en = (one: string) =>
    JSON.stringify({ items_one: one, items_other: "{{count}} items" });
  const { path, read, cleanup } = await projectOnDisk(
    {
      en: en("One item"),
      de: `{}`,
      ar: JSON.stringify({ items_one: "Ein Ding", items_other: "Dinge" }),
    },
    "i18next",
  );
  const root = nodePath.dirname(path);
  const warn = vi.spyOn(log, "warn");
  try {
    await translateFromDisk(path, { targetLocales: ["de"] });
    // edited by hand, then filled with the forms Arabic needs
    fs.writeFileSync(
      nodePath.join(root, "messages/ar.json"),
      JSON.stringify({ items_one: "Ein Ding!", items_other: "Dinge" }),
    );
    await translateFromDisk(path);
    fs.writeFileSync(nodePath.join(root, "messages/en.json"), en("One thing"));
    await translateFromDisk(path);
    expect(read("de")).toContain("One thing *");
    expect(warn).not.toHaveBeenCalledWith(expect.stringContaining("de: items"));
  } finally {
    await cleanup();
  }
});

test("a translation whose save failed is translated again, also if another locale's save changed how it reads back", async () => {
  // German is answered once Arabic is saved, which changes how German reads
  // back
  let holdGerman = false;
  const sources = stubGtTranslation(async (targetLocale) => {
    for (let i = 0; holdGerman && targetLocale === "de" && i < 300; i++) {
      if (read("ar").includes("*")) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  });
  const en = (one: string) =>
    JSON.stringify({ items_one: one, items_other: "{{count}} items" });
  const { path, read, cleanup } = await projectOnDisk(
    { en: en("One item"), de: `{}`, ar: `{}` },
    "i18next",
  );
  const root = nodePath.dirname(path);
  const de = nodePath.join(root, "messages/de.json");
  try {
    await translateFromDisk(path, { targetLocales: ["de"] });
    fs.writeFileSync(nodePath.join(root, "messages/en.json"), en("One thing"));
    fs.chmodSync(de, 0o444);
    holdGerman = true;
    await translateFromDisk(path).catch(() => {});
    holdGerman = false;
    fs.chmodSync(de, 0o644);
    expect(read("de")).not.toContain("One thing");

    sources.length = 0;
    await translateFromDisk(path);
    expect(sources).toContain("One thing");
    expect(read("de")).toContain("One thing *");
  } finally {
    fs.chmodSync(de, 0o644);
    await cleanup();
  }
});

test("a failed save of a translation whose forms were only reordered is tried again", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  // a formal "male" selects the first of the two forms
  const message = (forms: Array<[string, string]>) =>
    JSON.stringify({
      greet: [
        {
          declarations: ["input gender", "input tone"],
          selectors: ["gender", "tone"],
          match: Object.fromEntries([...forms, ["gender=*, tone=*", "Hello"]]),
        },
      ],
    });
  const male: [string, string] = ["gender=male, tone=*", "Hi sir"];
  const formal: [string, string] = ["gender=*, tone=formal", "Good day"];
  const { path, read, cleanup } = await projectOnDisk({
    en: message([male, formal]),
    de: `{}`,
  });
  const root = nodePath.dirname(path);
  const de = nodePath.join(root, "messages/de.json");
  const texts = stubEchoTranslation();
  try {
    await translateFromDisk(path);
    // the translation gets the same texts in another order, which a failed
    // save leaves on disk in the old one
    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      message([formal, male]),
    );
    fs.chmodSync(de, 0o444);
    await translateFromDisk(path).catch(() => {});
    fs.chmodSync(de, 0o644);

    texts.length = 0;
    await translateFromDisk(path);
    expect(texts).toContain("Good day");
    expect(Object.keys(JSON.parse(read("de")).greet[0].match)[0]).toBe(
      "gender=*, tone=formal",
    );
  } finally {
    fs.chmodSync(de, 0o644);
    await cleanup();
  }
});

test("a run killed after saving a locale leaves its translations up to date, not edited", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  // French `one` selects 0, so the plugin writes `0` before it: the
  // translation reads back otherwise than it was given
  const en = (one: string) =>
    JSON.stringify({
      items: [
        {
          declarations: ["input count", "local countPlural = count: plural"],
          selectors: ["countPlural"],
          match: {
            "countPlural=one": one,
            "countPlural=0": "No items",
            "countPlural=*": "{count} items",
          },
        },
      ],
    });
  const { path, read, cleanup } = await projectOnDisk({
    en: en("One item"),
    fr: `{}`,
    de: `{}`,
  });
  const root = nodePath.dirname(path);
  const lockFile = nodePath.join(root, "project.translations.lock.json");
  // the lock once French is saved, while German is still translating
  let killed: string | undefined;
  stubTranslationFetch(async (url) => {
    const query = new URL(url).searchParams;
    if (query.get("target") === "de" && killed === undefined) {
      // French's entry is written right after its save
      const frenchSaved = () =>
        JSON.parse(fs.readFileSync(lockFile, "utf8")).fr?.items !== undefined;
      for (let i = 0; i < 300 && !frenchSaved(); i++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      killed = fs.readFileSync(lockFile, "utf8");
    }
    return Response.json({
      data: {
        translations: [
          { translatedText: `${query.get("q")} (${query.get("target")})` },
        ],
      },
    });
  });
  const warn = vi.spyOn(log, "warn");
  try {
    await translateFromDisk(path);
    fs.writeFileSync(lockFile, killed!);
    fs.writeFileSync(nodePath.join(root, "messages/en.json"), en("One thing"));
    await translateFromDisk(path);
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining("Kept these translations"),
    );
    expect(read("fr")).toContain("One thing (fr)");
  } finally {
    await cleanup();
  }
});

test("while a translation is requested, the lock still says it is outdated", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { path, cleanup } = await projectOnDisk({
    en: `{"greeting": "Hello"}`,
    de: `{"greeting": "Hallo"}`,
  });
  const root = nodePath.dirname(path);
  const lockFile = nodePath.join(root, "project.translations.lock.json");
  try {
    stubEchoTranslation();
    await translateFromDisk(path);
    const entry = JSON.parse(fs.readFileSync(lockFile, "utf8")).de.greeting;
    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      `{"greeting": "Hi"}`,
    );
    // a run killed now leaves the lock as it is during the request
    let during: unknown;
    stubTranslationFetch(async () => {
      during = JSON.parse(fs.readFileSync(lockFile, "utf8")).de?.greeting;
      return new Response(null, { status: 400 });
    });
    await expect(translateFromDisk(path)).rejects.toThrow();
    expect(during).toEqual(entry);
  } finally {
    await cleanup();
  }
});

test("after a save that failed partway, the files that were written are recorded", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const root = fs.mkdtempSync(nodePath.join(os.tmpdir(), "inlang-translate-"));
  const path = nodePath.join(root, "project.inlang");
  fs.mkdirSync(nodePath.join(path, "plugins"), { recursive: true });
  fs.copyFileSync(
    createRequire(import.meta.url).resolve("@inlang/plugin-i18next"),
    nodePath.join(path, "plugins/i18next.js"),
  );
  fs.writeFileSync(
    nodePath.join(path, "settings.json"),
    JSON.stringify({
      baseLocale: "en",
      locales: ["en", "de"],
      modules: ["./project.inlang/plugins/i18next.js"],
      "plugin.inlang.i18next": {
        pathPattern: {
          a: "./messages/{locale}/a.json",
          b: "./messages/{locale}/b.json",
        },
      },
    }),
  );
  const write = (file: string, content: object) => {
    fs.mkdirSync(nodePath.dirname(nodePath.join(root, file)), {
      recursive: true,
    });
    fs.writeFileSync(nodePath.join(root, file), JSON.stringify(content));
  };
  write("messages/en/a.json", { x: "Hello" });
  write("messages/en/b.json", { y: "Bye" });
  write("messages/de/a.json", { x: "Hallo" });
  write("messages/de/b.json", { y: "Tschüss" });
  const deB = nodePath.join(root, "messages/de/b.json");
  const texts = stubEchoTranslation();
  const warn = vi.spyOn(log, "warn");
  try {
    await translateFromDisk(path);
    write("messages/en/a.json", { x: "Hi" });
    write("messages/en/b.json", { y: "Goodbye" });
    fs.chmodSync(deB, 0o444);
    await expect(translateFromDisk(path)).rejects.toThrow();
    fs.chmodSync(deB, 0o644);
    expect(
      JSON.parse(
        fs.readFileSync(nodePath.join(root, "messages/de/a.json"), "utf8"),
      ),
    ).toEqual({ x: "Hi (de)" });

    // the written file is up to date, the other one is still outdated
    texts.length = 0;
    await translateFromDisk(path);
    expect(texts).toEqual(["Goodbye"]);
    write("messages/en/a.json", { x: "Hey" });
    await translateFromDisk(path);
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining("Kept these translations"),
    );
  } finally {
    fs.chmodSync(deB, 0o644);
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a lock that can't be written stops the run before anything is translated", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { path, read, cleanup } = await projectOnDisk({
    en: `{"greeting": "Hello", "bye": "Bye"}`,
    de: `{"greeting": "Hallo"}`,
  });
  const lockFile = nodePath.join(
    nodePath.dirname(path),
    "project.translations.lock.json",
  );
  const texts = stubEchoTranslation();
  try {
    await translateFromDisk(path).catch(() => {});
    fs.writeFileSync(
      nodePath.join(nodePath.dirname(path), "messages/de.json"),
      `{"greeting": "Hallo"}`,
    );
    texts.length = 0;
    fs.chmodSync(lockFile, 0o444);
    await expect(translateFromDisk(path)).rejects.toThrow(
      "project.translations.lock.json",
    );
    expect(texts).toEqual([]);
    expect(JSON.parse(read("de"))).toEqual({ greeting: "Hallo" });
  } finally {
    fs.chmodSync(lockFile, 0o644);
    await cleanup();
  }
});

test("a source message without its variable isn't translated again on the next run", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { path, cleanup } = await projectOnDisk({
    en: `{"greeting": "Hello {name}"}`,
    de: `{}`,
  });
  const texts = stubEchoTranslation();
  try {
    await translateFromDisk(path);
    fs.writeFileSync(
      nodePath.join(nodePath.dirname(path), "messages/en.json"),
      `{"greeting": "Hi"}`,
    );
    await translateFromDisk(path);
    expect(texts.at(-1)).toBe("Hi");
    texts.length = 0;
    await translateFromDisk(path);
    expect(texts).toEqual([]);
  } finally {
    await cleanup();
  }
});

test("a target locale given twice translates a changed message once, without its old forms", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { path, read, cleanup } = await projectOnDisk({
    en: JSON.stringify({
      items: [
        {
          declarations: ["input count", "local countPlural = count: plural"],
          selectors: ["countPlural"],
          match: { "countPlural=one": "One item", "countPlural=*": "Items" },
        },
      ],
    }),
    de: `{}`,
  });
  stubEchoTranslation();
  try {
    await translateFromDisk(path);
    fs.writeFileSync(
      nodePath.join(nodePath.dirname(path), "messages/en.json"),
      `{"items": "Things"}`,
    );
    await translateFromDisk(path, { targetLocales: ["de,de"] });
    expect(read("de")).toContain("Things (de)");
    expect(read("de")).not.toContain("One item");
  } finally {
    await cleanup();
  }
});

test("a bundle id or locale such as __proto__ or constructor is only a lock entry", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { path, read, cleanup } = await projectOnDisk({
    en: `{"constructor": "Hello"}`,
    de: `{"constructor": "Hallo"}`,
  });
  const root = nodePath.dirname(path);
  fs.writeFileSync(
    nodePath.join(root, "project.translations.lock.json"),
    `{"__proto__": {"injected": {"source": "s", "target": "t"}}}`,
  );
  const texts = stubEchoTranslation();
  try {
    await translateFromDisk(path);
    expect(({} as Record<string, unknown>).injected).toBeUndefined();
    expect(texts).toEqual([]);

    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      `{"constructor": "Hi"}`,
    );
    await translateFromDisk(path);
    expect(texts).toEqual(["Hi"]);
    expect(JSON.parse(read("de")).constructor).toBe("Hi (de)");
  } finally {
    await cleanup();
  }
});

test("a translation edited by hand is kept and listed once, and a deleted one is translated again", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { path, read, cleanup } = await projectOnDisk({
    en: `{"greeting": "Hello", "bye": "Bye"}`,
    de: `{"greeting": "Hallo", "bye": "Tschüss"}`,
  });
  const root = nodePath.dirname(path);
  const lockFile = nodePath.join(root, "project.translations.lock.json");
  const texts = stubEchoTranslation();
  const warn = vi.spyOn(log, "warn");
  try {
    // existing translations get a baseline
    await translateFromDisk(path);
    expect(texts).toEqual([]);
    const lock = JSON.parse(fs.readFileSync(lockFile, "utf8"));
    lock.de.bye = "broken";
    fs.writeFileSync(lockFile, JSON.stringify(lock));

    fs.writeFileSync(
      nodePath.join(root, "messages/de.json"),
      `{"greeting": "Servus", "bye": "Tschüss"}`,
    );
    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      `{"greeting": "Hi", "bye": "Goodbye"}`,
    );
    await translateFromDisk(path);
    // a broken entry is a new baseline
    expect(texts).toEqual([]);
    expect(read("de")).toBe(`{"greeting": "Servus", "bye": "Tschüss"}`);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(
        "delete them to translate them again:\n  de: greeting",
      ),
    );
    warn.mockClear();
    await translateFromDisk(path);
    expect(warn).not.toHaveBeenCalled();

    // deleted, it is translated from the current source
    fs.writeFileSync(
      nodePath.join(root, "messages/de.json"),
      `{"bye": "Tschüss"}`,
    );
    await translateFromDisk(path);
    expect(texts).toEqual(["Hi"]);
    texts.length = 0;
    await translateFromDisk(path);
    expect(texts).toEqual([]);
  } finally {
    await cleanup();
  }
});

test.each([
  `{}`,
  `{"greeting": "", "bye": ""}`,
  `{"greeting": " ", "bye": " "}`,
])(
  "a translation a coding agent writes after a run without a key is translated again once its source changes (de: %s)",
  async (de) => {
    clearProviderEnv();
    vi.stubEnv("CODEX_THREAD_ID", "thread");
    const { path, cleanup } = await projectOnDisk({
      en: `{"greeting": "Hello", "bye": "Bye"}`,
      de,
    });
    const root = nodePath.dirname(path);
    try {
      await expect(translateFromDisk(path)).rejects.toThrow(
        MachineTranslateError,
      );
      // the agent writes the translations itself, then the user adds a key
      // and the agent changes a source message
      fs.writeFileSync(
        nodePath.join(root, "messages/de.json"),
        `{"greeting": "Hallo", "bye": "Tschüss"}`,
      );
      fs.writeFileSync(
        nodePath.join(root, "messages/en.json"),
        `{"greeting": "Hi", "bye": "Bye"}`,
      );
      const sources = stubGtTranslation();
      await translateFromDisk(path);
      expect(sources).toEqual(["Hi"]);
    } finally {
      await cleanup();
    }
  },
);

/** A message-format plural with the forms in `match`. */
const itemsPlural = (match: Record<string, string>) =>
  JSON.stringify({
    items: [
      {
        declarations: ["input count", "local countPlural = count: plural"],
        selectors: ["countPlural"],
        match,
      },
    ],
  });

test("a translation edited by hand where its source form is blank is kept when another source form changes", async () => {
  const en = (one: string) =>
    itemsPlural({ "countPlural=one": one, "countPlural=*": "" });
  const { path, read, cleanup } = await projectOnDisk({
    en: en("One item"),
    ja: `{}`,
  });
  const root = nodePath.dirname(path);
  stubGtTranslation();
  try {
    // Japanese uses only the catch-all, so it gets the blank source form
    await translateFromDisk(path);
    fs.writeFileSync(
      nodePath.join(root, "messages/ja.json"),
      itemsPlural({ "countPlural=*": "アイテム" }),
    );
    fs.writeFileSync(nodePath.join(root, "messages/en.json"), en("One thing"));
    await translateFromDisk(path);
    expect(read("ja")).toContain("アイテム");
  } finally {
    await cleanup();
  }
});

test("a blank plural counts as missing when a source form it uses has text, also next to a blank one", async () => {
  clearProviderEnv();
  vi.stubEnv("CODEX_THREAD_ID", "thread");
  const en = (other: string) =>
    itemsPlural({ "countPlural=one": "", "countPlural=*": other });
  const { path, cleanup } = await projectOnDisk({
    en: en("Items"),
    ja: itemsPlural({ "countPlural=*": "" }),
  });
  const root = nodePath.dirname(path);
  try {
    await expect(translateFromDisk(path)).rejects.toThrow();
    fs.writeFileSync(
      nodePath.join(root, "messages/ja.json"),
      itemsPlural({ "countPlural=*": "アイテム" }),
    );
    fs.writeFileSync(nodePath.join(root, "messages/en.json"), en("Products"));
    const sources = stubGtTranslation();
    await translateFromDisk(path);
    expect(sources).toEqual(["Products"]);
  } finally {
    await cleanup();
  }
});

test("an unconfirmed blank placeholder is translated again after a hand fill and a source change", async () => {
  clearProviderEnv();
  vi.stubEnv("CODEX_THREAD_ID", "thread");
  const en = (one: string, other: string) =>
    itemsPlural({ "countPlural=one": one, "countPlural=*": other });
  const { path, read, cleanup } = await projectOnDisk({
    en: en("One item", "Items"),
    de: `{"items": ""}`,
  });
  const root = nodePath.dirname(path);
  const warn = vi.spyOn(log, "warn");
  try {
    await translateFromDisk(path);
    fs.writeFileSync(
      nodePath.join(root, "messages/de.json"),
      itemsPlural({
        "countPlural=one": "Ein Artikel",
        "countPlural=*": "Artikel",
      }),
    );
    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      en("One product", "Products"),
    );
    const sources = stubGtTranslation();
    await translateFromDisk(path);
    expect(sources).toEqual(["One product", "Products"]);
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining("Kept these translations"),
    );
    expect(read("de")).toContain("One product *");
    expect(read("de")).toContain("Products *");
  } finally {
    await cleanup();
  }
});

for (const intermediateRun of [false, true]) {
  test(`a hand-filled plural with different selectors is kept when the source changes${intermediateRun ? " after an intermediate run" : ""}`, async () => {
    clearProviderEnv();
    vi.stubEnv("CODEX_THREAD_ID", "thread");
    const en = (text: string) => JSON.stringify({ items: text });
    const hand = {
      "countPlural=one": "Один товар",
      "countPlural=few": "Несколько товаров",
      "countPlural=many": "Много товаров",
      "countPlural=*": "Товары",
    };
    const { path, read, cleanup } = await projectOnDisk({
      en: en("Items: {count}"),
      ru: itemsPlural({
        "countPlural=one": "",
        "countPlural=few": "",
        "countPlural=many": "",
        "countPlural=*": "",
      }),
    });
    const root = nodePath.dirname(path);
    const warn = vi.spyOn(log, "warn");
    try {
      await translateFromDisk(path);
      fs.writeFileSync(
        nodePath.join(root, "messages/ru.json"),
        itemsPlural(hand),
      );
      const sources = stubGtTranslation();
      if (intermediateRun) {
        await translateFromDisk(path);
        expect(sources).toEqual([]);
        sources.length = 0;
      }
      fs.writeFileSync(
        nodePath.join(root, "messages/en.json"),
        en("Products: {count}"),
      );
      await translateFromDisk(path);
      expect(sources).toEqual([]);
      expect(JSON.parse(read("ru")).items[0]).toMatchObject({
        selectors: ["countPlural"],
        match: hand,
      });
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining("Kept these translations"),
      );

      sources.length = 0;
      fs.writeFileSync(
        nodePath.join(root, "messages/en.json"),
        itemsPlural({
          "countPlural=one": "One product",
          "countPlural=*": "Products",
        }),
      );
      await translateFromDisk(path);
      expect(sources).toEqual([]);
      expect(JSON.parse(read("ru")).items[0]).toMatchObject({
        selectors: ["countPlural"],
        match: hand,
      });
    } finally {
      await cleanup();
    }
  });
}

test("a placeholder filled with reordered selectors is translated again after a source change", async () => {
  clearProviderEnv();
  vi.stubEnv("CODEX_THREAD_ID", "thread");
  const withSelectors = (json: string, selectors: string[]) => {
    const value = JSON.parse(json);
    value.items[0].selectors = selectors;
    value.items[0].declarations.push("input gender");
    return JSON.stringify(value);
  };
  const en = (one: string, other: string) =>
    withSelectors(
      itemsPlural({ "countPlural=one": one, "countPlural=*": other }),
      ["countPlural", "gender"],
    );
  const de = (one: string, other: string) =>
    withSelectors(
      itemsPlural({ "countPlural=one": one, "countPlural=*": other }),
      ["gender", "countPlural"],
    );
  const { path, cleanup } = await projectOnDisk({
    en: en("One item", "Items"),
    de: de("", ""),
  });
  const root = nodePath.dirname(path);
  try {
    await expect(translateFromDisk(path)).rejects.toThrow();
    fs.writeFileSync(
      nodePath.join(root, "messages/de.json"),
      de("Ein Artikel", "Artikel"),
    );
    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      en("One product", "Products"),
    );
    const sources = stubGtTranslation();
    await translateFromDisk(path);
    expect(sources).toEqual(["One product", "Products"]);
  } finally {
    await cleanup();
  }
});

test("a confirmed blank translation keeps its history when the source becomes plain text", async () => {
  const en = itemsPlural({
    "countPlural=one": "One item",
    "countPlural=*": "",
  });
  const { path, read, cleanup } = await projectOnDisk({ en, ja: `{}` });
  const root = nodePath.dirname(path);
  const sources = stubGtTranslation();
  try {
    await translateFromDisk(path);
    expect(JSON.parse(read("ja")).items[0].match["countPlural=*"]).toBe("");
    sources.length = 0;
    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      `{"items": "Products"}`,
    );
    await translateFromDisk(path);
    expect(sources).toEqual(["Products"]);
  } finally {
    await cleanup();
  }
});

test("a saved blank keeps its history when reload fails and the source changes", async () => {
  const en = itemsPlural({
    "countPlural=one": "One item",
    "countPlural=*": "",
  });
  const { project, path, read, cleanup } = await projectOnDisk({
    en,
    ja: `{}`,
  });
  const root = nodePath.dirname(path);
  const lockFile = nodePath.join(root, "project.translations.lock.json");
  const sources = stubGtTranslation();
  try {
    await expect(
      translateCommandAction({
        project,
        save: () => saveProjectToDirectory({ fs: fs.promises, path, project }),
        lockFile: {
          path: lockFile,
          reload: async () => {
            throw new Error("reload failed");
          },
        },
      }),
    ).rejects.toThrow("reload failed");
    expect(JSON.parse(read("ja")).items[0].match["countPlural=*"]).toBe("");

    sources.length = 0;
    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      `{"items": "Products"}`,
    );
    await translateFromDisk(path);
    expect(sources).toEqual(["Products"]);
    sources.length = 0;
    await translateFromDisk(path);
    expect(sources).toEqual([]);
  } finally {
    await cleanup();
  }
});

test("a legacy unconfirmed blank lock entry keeps its history when the source changes", async () => {
  const en = itemsPlural({
    "countPlural=one": "One item",
    "countPlural=*": "",
  });
  const { project, path, cleanup } = await projectOnDisk({
    en,
    ja: itemsPlural({ "countPlural=*": "" }),
  });
  const root = nodePath.dirname(path);
  const lockFile = nodePath.join(root, "project.translations.lock.json");
  const sources = stubGtTranslation();
  try {
    const bundles = await selectBundleNested(project.db).selectAll().execute();
    fs.writeFileSync(
      lockFile,
      JSON.stringify({
        ja: {
          items: {
            source: sourceHash(bundles[0]!, "en"),
            target: "",
          },
        },
      }),
    );

    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      `{"items": "Products"}`,
    );
    await translateFromDisk(path);
    expect(sources).toEqual(["Products"]);
    sources.length = 0;
    await translateFromDisk(path);
    expect(sources).toEqual([]);
  } finally {
    await cleanup();
  }
});

test("a blank placeholder added after a missing key is still retranslated after hand edit", async () => {
  clearProviderEnv();
  vi.stubEnv("CODEX_THREAD_ID", "thread");
  const en = itemsPlural({
    "countPlural=one": "One item",
    "countPlural=*": "",
  });
  const { path, cleanup } = await projectOnDisk({ en, de: `{}` });
  const root = nodePath.dirname(path);
  try {
    await expect(translateFromDisk(path)).rejects.toThrow();
    fs.writeFileSync(nodePath.join(root, "messages/de.json"), `{"items": ""}`);
    await translateFromDisk(path);
    fs.writeFileSync(
      nodePath.join(root, "messages/de.json"),
      `{"items": "Hand edit"}`,
    );
    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      `{"items": "Products"}`,
    );
    const sources = stubGtTranslation();
    await translateFromDisk(path);
    expect(sources).toEqual(["Products"]);
  } finally {
    await cleanup();
  }
});

test("a lock that can't be written doesn't hide how to set up a provider", async () => {
  clearProviderEnv();
  vi.stubEnv("CODEX_THREAD_ID", "thread");
  const { path, cleanup } = await projectOnDisk({
    en: `{"greeting": "Hello"}`,
    de: `{}`,
  });
  const lockFile = nodePath.join(
    nodePath.dirname(path),
    "project.translations.lock.json",
  );
  fs.writeFileSync(lockFile, "{}\n");
  fs.chmodSync(lockFile, 0o444);
  const warn = vi.spyOn(log, "warn");
  try {
    await expect(translateFromDisk(path)).rejects.toThrow(
      /^No translation provider configured/,
    );
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(
        /^Couldn't write project\.translations\.lock\.json: /,
      ),
    );
  } finally {
    fs.chmodSync(lockFile, 0o644);
    await cleanup();
  }
});

test("a missing translation counts as made from its source as it was when the last run found it missing", async () => {
  clearProviderEnv();
  vi.stubEnv("CODEX_THREAD_ID", "thread");
  const { path, cleanup } = await projectOnDisk({
    en: `{"greeting": "Hello"}`,
    de: `{}`,
  });
  const root = nodePath.dirname(path);
  try {
    await expect(translateFromDisk(path)).rejects.toThrow();
    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      `{"greeting": "Hi"}`,
    );
    await expect(translateFromDisk(path)).rejects.toThrow();
    fs.writeFileSync(
      nodePath.join(root, "messages/de.json"),
      `{"greeting": "Servus"}`,
    );
    const sources = stubGtTranslation();
    await translateFromDisk(path);
    expect(sources).toEqual([]);
  } finally {
    await cleanup();
  }
});

test.each(["<<<<<<< HEAD", "null", "[]", '"lock"', "1"])(
  "an unreadable lock (%s) is reported and left as it is",
  async (content) => {
    vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
    const { path, cleanup } = await projectOnDisk({
      en: `{"greeting": "Hello"}`,
      de: `{"greeting": "Hallo"}`,
    });
    const lockFile = nodePath.join(
      nodePath.dirname(path),
      "project.translations.lock.json",
    );
    fs.writeFileSync(lockFile, content);
    const warn = vi.spyOn(log, "warn");
    try {
      await translateFromDisk(path);
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining("Couldn't read project.translations.lock.json"),
      );
      expect(fs.readFileSync(lockFile, "utf8")).toBe(content);
    } finally {
      await cleanup();
    }
  },
);

test("a lock that can't be written fails a run with nothing to translate, by name", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { path, cleanup } = await projectOnDisk({
    en: `{"greeting": "Hello"}`,
    de: `{}`,
  });
  const root = nodePath.dirname(path);
  const lockFile = nodePath.join(root, "project.translations.lock.json");
  stubEchoTranslation();
  try {
    await translateFromDisk(path);
    // a translation added by hand gets an entry
    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      `{"greeting": "Hello", "bye": "Bye"}`,
    );
    fs.writeFileSync(
      nodePath.join(root, "messages/de.json"),
      `{"greeting": "Hello (de)", "bye": "Tschüss"}`,
    );
    fs.chmodSync(lockFile, 0o444);
    const error = await translateFromDisk(path).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(MachineTranslateError);
    expect((error as Error).message).toMatch(
      /^Couldn't write project\.translations\.lock\.json: /,
    );
  } finally {
    fs.chmodSync(lockFile, 0o644);
    await cleanup();
  }
});

test("a run that fails partway still says it created the lock and what it translated again", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { path, read, cleanup } = await projectOnDisk({
    en: `{"greeting": "Hello", "bye": "Bye"}`,
    de: `{}`,
  });
  const root = nodePath.dirname(path);
  const lockFile = nodePath.join(root, "project.translations.lock.json");
  // "Bye" comes back empty, so it is rejected
  stubTranslationFetch(async (url: string) => {
    const q = new URL(url).searchParams.get("q")!;
    return Response.json({
      data: { translations: [{ translatedText: q === "Bye" ? "" : `${q} *` }] },
    });
  });
  const info = vi.spyOn(log, "info");
  try {
    await expect(translateFromDisk(path)).rejects.toThrow();
    expect(info).toHaveBeenCalledWith(
      expect.stringContaining(
        "Created project.translations.lock.json; commit it.",
      ),
    );

    fs.writeFileSync(
      nodePath.join(root, "messages/en.json"),
      `{"greeting": "Hi", "bye": "Bye"}`,
    );
    info.mockClear();
    await expect(translateFromDisk(path)).rejects.toThrow();
    expect(JSON.parse(read("de")).greeting).toBe("Hi *");
    expect(info).toHaveBeenCalledWith(
      "Translated 1 message again whose source changed: de (greeting).",
    );
    expect(fs.existsSync(lockFile)).toBe(true);
  } finally {
    await cleanup();
  }
});

test("a failed save fails the run, without claiming success", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { project, path, read, cleanup } = await projectOnDisk({
    en: `{"alpha": "Alpha"}`,
    de: `{}`,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (url: string) => {
      const query = new URL(url).searchParams;
      return Response.json({
        data: {
          translations: [
            { translatedText: `${query.get("q")} (${query.get("target")})` },
          ],
        },
      });
    }),
  );
  const success = vi.spyOn(log, "success");
  const de = nodePath.join(path, "../messages/de.json");
  fs.chmodSync(de, 0o444);
  try {
    await expect(translateAndSave({ project, path })).rejects.toThrow(
      /^The translations couldn't be saved: .*EACCES/,
    );
    expect(success).not.toHaveBeenCalled();
    expect(read("de")).toBe(`{}`);
  } finally {
    fs.chmodSync(de, 0o644);
    await cleanup();
  }
});

test("a failed save still says why translation stopped", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  skipRetryDelay();
  const { project, path, read, cleanup } = await projectOnDisk({
    en: `{"alpha": "Alpha", "beta": "Beta"}`,
    de: `{}`,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (url: string) => {
      const query = new URL(url).searchParams;
      if (query.get("q") === "Beta") return unavailableResponse();
      return Response.json({
        data: {
          translations: [
            { translatedText: `${query.get("q")} (${query.get("target")})` },
          ],
        },
      });
    }),
  );
  const de = nodePath.join(path, "../messages/de.json");
  fs.chmodSync(de, 0o444);
  try {
    const error = await translateAndSave({ project, path }).catch(
      (error: unknown) => error as Error,
    );
    expect(error).toBeInstanceOf(MachineTranslateError);
    // the provider's failure, then the save's, without "Saved the 1 translation"
    expect((error as Error).message).toMatch(
      new RegExp(
        `^${SERVICE_UNAVAILABLE_ERROR.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\nThe translations couldn't be saved: .*EACCES`,
      ),
    );
    expect(read("de")).toBe(`{}`);
  } finally {
    fs.chmodSync(de, 0o644);
    await cleanup();
  }
});

test("a new message gets a locale only with all its translations", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  skipRetryDelay();
  const plural = `[{"declarations": ["input count", "local countPlural = count: plural"], "selectors": ["countPlural"], "match": {"countPlural=one": "One item", "countPlural=*": "Many items"}}]`;
  const { project, path, read, cleanup } = await projectOnDisk({
    en: `{"items": ${plural}, "alpha": "Alpha"}`,
    de: `{}`,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (url: string) => {
      const query = new URL(url).searchParams;
      if (query.get("q") === "Many items") return unavailableResponse();
      return Response.json({
        data: {
          translations: [
            { translatedText: `${query.get("q")} (${query.get("target")})` },
          ],
        },
      });
    }),
  );
  try {
    await expect(translateAndSave({ project, path })).rejects.toThrow(
      "Saved the 1 translation that came back.",
    );
    // "One item (de)" came back too, but without the catch-all it would
    // match nothing
    const de = JSON.parse(read("de"));
    expect(de).toMatchObject({ alpha: "Alpha (de)" });
    expect(de).not.toHaveProperty("items");
  } finally {
    await cleanup();
  }
});

test("a message that exists keeps the translations that came back", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  skipRetryDelay();
  const select = (match: string) =>
    `[{"declarations": ["input gender"], "selectors": ["gender"], "match": {${match}}}]`;
  const { project, path, read, cleanup } = await projectOnDisk({
    en: `{"greeting": ${select('"gender=male": "He", "gender=female": "She", "gender=*": "They"')}}`,
    // a fallback written by hand
    de: `{"greeting": ${select('"gender=*": "Sie"')}}`,
  });
  let failing = true;
  const fetch = vi.fn().mockImplementation(async (url: string) => {
    const query = new URL(url).searchParams;
    if (query.get("q") === "She" && failing) return unavailableResponse();
    return Response.json({
      data: {
        translations: [
          { translatedText: `${query.get("q")} (${query.get("target")})` },
        ],
      },
    });
  });
  stubTranslationFetch(fetch);
  try {
    await expect(translateAndSave({ project, path })).rejects.toThrow(
      "Saved the 1 translation that came back.",
    );
    expect(JSON.parse(read("de")).greeting[0].match).toEqual({
      "gender=male": "He (de)",
      "gender=*": "Sie",
    });
    // the next run asks only for the one that failed
    failing = false;
    const calls = fetch.mock.calls.length;
    await translateAndSave({ project, path });
    expect(
      fetch.mock.calls
        .slice(calls)
        .map(([url]) => new URL(url).searchParams.get("q")),
    ).toEqual(["She"]);
    expect(JSON.parse(read("de")).greeting[0].match).toEqual({
      "gender=male": "He (de)",
      "gender=female": "She (de)",
      "gender=*": "Sie",
    });
  } finally {
    await cleanup();
  }
});

test("a translated plural form goes before the existing catch-all, other entries stay byte-identical", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const plural = (match: string) =>
    `[{"declarations": ["input count", "local countPlural = count: plural"], "selectors": ["countPlural"], "match": {${match}}}]`;
  const en = `{\n  "items": ${plural('"countPlural=one": "One item", "countPlural=*": "Many items"')},\n  "alpha": "Alpha"\n}\n`;
  // only the catch-all; odd formatting that the exporter wouldn't reproduce
  const de = `{\n  "alpha":   "Alpha (de)",\n  "items": ${plural('"countPlural=*": "Viele Dinge"')}\n}\n`;
  const { project, path, read, cleanup } = await projectOnDisk({ en, de });
  const fetch = vi.fn().mockImplementation(async (url: string) => {
    const query = new URL(url).searchParams;
    return Response.json({
      data: {
        translations: [
          { translatedText: `${query.get("q")} (${query.get("target")})` },
        ],
      },
    });
  });
  stubTranslationFetch(fetch);
  try {
    await translateAndSave({ project, path });
    expect(fetch).toHaveBeenCalledTimes(1);

    const after = read("de");
    expect(after.startsWith(`{\n  "alpha":   "Alpha (de)",\n`)).toBe(true);
    expect(Object.keys(JSON.parse(after).items[0].match)).toEqual([
      "countPlural=one",
      "countPlural=*",
    ]);
    expect(JSON.parse(after).items[0].match["countPlural=*"]).toBe(
      "Viele Dinge",
    );
    expect(read("en")).toBe(en);
    // one variant per form in the project, in the order of the file
    const [bundle] = (await selectBundleNested(project.db).execute()).filter(
      (bundle) => bundle.id === "items",
    );
    const deMessage = bundle!.messages.find((m) => m.locale === "de")!;
    expect(
      deMessage.variants.map((variant) => variant.matches[0]!.type),
    ).toEqual(["literal-match", "catchall-match"]);

    // nothing left to translate: the files stay as they are
    await translateAndSave({ project, path });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(read("de")).toBe(after);
  } finally {
    await cleanup();
  }
});

/** A batch provider that records its calls and translates `text` to `text (locale)`. */
function fakeBatchProvider(
  translateBatch: (
    args: TranslateBatchArgs,
  ) => Promise<TranslateBatchResult> = async (args) => ({
    ok: true,
    translatedTexts: Object.fromEntries(
      Object.entries(args.texts).map(([key, { text }]) => [
        key,
        `${text} (${args.targetLocale})`,
      ]),
    ),
  }),
) {
  const calls: TranslateBatchArgs[] = [];
  const provider: BatchMachineTranslateProvider = {
    supportsContext: true,
    translateBatch: (args) => {
      calls.push(args);
      return translateBatch(args);
    },
  };
  return { provider, calls };
}

async function projectWithTextBundles(locales: string[], count: number) {
  const project = await loadProjectInMemory({
    blob: await newProject({ settings: { baseLocale: "en", locales } }),
  });
  for (let index = 0; index < count; index++) {
    await insertBundleNested(
      project.db,
      textBundle(`bundle${index}`, `Text ${index}`),
    );
  }
  return project;
}

/** Gives a run time to start more requests than it should. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

test("a batch provider gets the texts of every bundle of a locale in requests of at most 50", async () => {
  const project = await projectWithTextBundles(["en", "de"], 120);
  const { provider, calls } = fakeBatchProvider();
  try {
    await translateCommandAction({ project, provider });
    expect(calls.map((call) => Object.keys(call.texts).length)).toEqual([
      50, 50, 20,
    ]);
  } finally {
    await project.close();
  }
});

test("a batch provider gets one request per locale", async () => {
  const project = await projectWithTextBundles(["en", "de", "fr"], 2);
  const { provider, calls } = fakeBatchProvider();
  try {
    await translateCommandAction({ project, provider });
    expect(
      calls.map((call) => [
        call.sourceLocale,
        call.targetLocale,
        Object.values(call.texts).map(({ text }) => text),
      ]),
    ).toEqual([
      ["en", "de", ["Text 0", "Text 1"]],
      ["en", "fr", ["Text 0", "Text 1"]],
    ]);
  } finally {
    await project.close();
  }
});

test("batch translations go to the variants their keys name", async () => {
  const project = await loadProjectInMemory({
    blob: await newProject({
      settings: { baseLocale: "en", locales: ["en", "de"] },
    }),
  });
  await insertBundleNested(project.db, {
    ...textBundle("hello", "Hello"),
    description: "A greeting",
  });
  await insertBundleNested(project.db, textBundle("bye", "Bye"));
  await insertBundleNested(project.db, {
    ...textBundle("empty", "Empty"),
    description: "",
  });
  const { provider, calls } = fakeBatchProvider();
  try {
    await translateCommandAction({ project, provider });
    // no context for a missing or an empty description
    expect(calls[0]?.texts).toEqual({
      "0": { text: "Bye" },
      "1": { text: "Empty" },
      "2": { text: "Hello", context: "A greeting" },
    });
    const bundles = await selectBundleNested(project.db).execute();
    const deText = (id: string) =>
      bundles
        .find((bundle) => bundle.id === id)
        ?.messages.find((message) => message.locale === "de")?.variants[0]
        ?.pattern;
    expect(deText("hello")).toEqual([{ type: "text", value: "Hello (de)" }]);
    expect(deText("bye")).toEqual([{ type: "text", value: "Bye (de)" }]);
    expect(deText("empty")).toEqual([{ type: "text", value: "Empty (de)" }]);
  } finally {
    await project.close();
  }
});

test("a blank translation is missing unless its source is blank too", async () => {
  const project = await projectWithTextBundles(["en", "de"], 0);
  const withGerman = (id: string, en: string, de: string): NewBundleNested => {
    const bundle = textBundle(id, en);
    return {
      ...bundle,
      messages: [
        ...bundle.messages,
        {
          id: `${id}_de`,
          bundle_id: id,
          locale: "de",
          variants: [
            {
              id: `${id}_de`,
              message_id: `${id}_de`,
              pattern: [{ type: "text", value: de }],
            },
          ],
        },
      ],
    };
  };
  // `inlang check` reports both as empty translations
  await insertBundleNested(project.db, withGerman("blank", "Hello", " \n "));
  await insertBundleNested(project.db, withGerman("both", " ", ""));
  const { provider, calls } = fakeBatchProvider();
  try {
    await translateCommandAction({ project, provider });
    expect(
      calls.flatMap((call) =>
        Object.values(call.texts).map(({ text }) => text),
      ),
    ).toEqual(["Hello"]);
  } finally {
    await project.close();
  }
});

test("at most 16 single-text requests are in flight and provider failures stop new requests", async () => {
  const project = await projectWithTextBundles(["en", "de"], 20);
  /** Settles a request in flight, successfully or not. */
  const pending: Array<(failure?: TranslateFailure) => void> = [];
  const provider = {
    translateText: () =>
      new Promise<TranslateTextResult>((resolve) =>
        pending.push((failure) =>
          resolve(failure ?? { ok: true, translatedText: "x" }),
        ),
      ),
  };
  try {
    const run = translateCommandAction({ project, provider }).then(
      () => undefined,
      (error: unknown) => error,
    );
    await vi.waitFor(() => expect(pending).toHaveLength(16));
    await settle();
    expect(pending).toHaveLength(16);
    // a finished request makes room for one more
    pending[0]!();
    await vi.waitFor(() => expect(pending).toHaveLength(17));
    pending[1]!({ ok: false, error: "First failure." });
    await settle();
    expect(pending).toHaveLength(17);
    // a request in flight that fails after the first failure
    pending[2]!({ ok: false, error: "Another failure." });
    for (const settleRequest of pending.slice(3)) settleRequest();
    // failures already in flight are reported too
    const error = await run;
    expect(error).toBeInstanceOf(MachineTranslateError);
    expect((error as Error).message).toBe(
      "First failure.\nAnother failure.\nSaved the 15 translations that came back. Run again to translate the rest.",
    );
    expect(pending).toHaveLength(17);
  } finally {
    await project.close();
  }
});

test("a provider failure stops requests the community service has queued", async () => {
  // 16 requests in flight, of which the service sends 6 at once
  const project = await projectWithTextBundles(["en", "de"], 20);
  const sent: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (url: string) => {
      const query = new URL(url).searchParams;
      sent.push(query.get("q")!);
      if (query.get("q") === "Text 0") {
        return new Response(null, { status: 401, statusText: "Unauthorized" });
      }
      await new Promise((resolve) => setTimeout(resolve, 30));
      return Response.json({
        data: { translations: [{ translatedText: "x" }] },
      });
    }),
  );
  try {
    const error = (await translateCommandAction({
      project,
      provider: createDemosjarcoTranslateProvider(),
    }).catch((error: unknown) => error)) as Error;
    // the 6 sent at once, and at most the one that got the failure's slot
    // before the run stopped; without the stop, all 20 would be sent
    expect(sent.length).toBeLessThanOrEqual(7);
    // the requests the stop kept from being sent aren't failures of their own
    expect(error.message).toMatch(
      /^401 Unauthorized: translating from en to de\nSaved the \d+ translations that came back\./,
    );
  } finally {
    await project.close();
  }
});

test("at most 4 batch requests are in flight", async () => {
  // locales are translated one after another: 6 batches of 50 texts in one
  const project = await projectWithTextBundles(["en", "de"], 300);
  const pending: Array<() => void> = [];
  const provider = {
    translateBatch: ({ texts }: { texts: Record<string, unknown> }) =>
      new Promise<{ ok: true; translatedTexts: Record<string, string> }>(
        (resolve) =>
          pending.push(() =>
            resolve({
              ok: true,
              translatedTexts: Object.fromEntries(
                Object.keys(texts).map((key) => [key, "x"]),
              ),
            }),
          ),
      ),
  };
  try {
    const run = translateCommandAction({ project, provider });
    await vi.waitFor(() => expect(pending).toHaveLength(4));
    await settle();
    expect(pending).toHaveLength(4);
    for (let index = 0; index < 6; index++) {
      await vi.waitFor(() => expect(pending.length).toBeGreaterThan(index));
      pending[index]!();
    }
    expect(await run).toMatchObject({ translated: 300 });
  } finally {
    await project.close();
  }
});

test("a batch provider can set its own texts per request and requests in flight", async () => {
  // 3 locales of 40 texts: 6 requests of 20, 5 of them at once
  const project = await projectWithTextBundles(["en", "de", "fr", "ja"], 40);
  const pending: Array<{ size: number; answer: () => void }> = [];
  const provider: BatchMachineTranslateProvider = {
    maxTextsPerRequest: 20,
    maxConcurrentRequests: 5,
    translateBatch: ({ texts }) =>
      new Promise((resolve) =>
        pending.push({
          size: Object.keys(texts).length,
          answer: () =>
            resolve({
              ok: true,
              translatedTexts: Object.fromEntries(
                Object.keys(texts).map((key) => [key, "x"]),
              ),
            }),
        }),
      ),
  };
  try {
    const run = translateCommandAction({ project, provider });
    await vi.waitFor(() => expect(pending).toHaveLength(5));
    await settle();
    expect(pending).toHaveLength(5);
    pending[0]!.answer();
    await vi.waitFor(() => expect(pending).toHaveLength(6));
    for (const request of pending.slice(1)) request.answer();
    expect(await run).toMatchObject({ translated: 120 });
    expect(pending.map(({ size }) => size)).toEqual([20, 20, 20, 20, 20, 20]);
  } finally {
    await project.close();
  }
});

test("a permanent text error cannot starve messages behind an incomplete new message", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "google");
  vi.stubEnv("INLANG_GOOGLE_TRANSLATE_API_KEY", "test-key");
  const { project, path, read, cleanup } = await projectOnDisk({
    en: JSON.stringify({
      a_blocker: [
        {
          declarations: ["input tone"],
          selectors: ["tone"],
          match: {
            "tone=a": "Bad",
            "tone=b": "B",
            "tone=c": "C",
            "tone=*": "D",
          },
        },
      ],
      b_after: "After B",
      c_after: "After C",
    }),
    de: "{}",
  });
  const fetch = vi.fn(async (url: string) => {
    const text = new URL(url).searchParams.get("q");
    if (text === "Bad")
      return new Response(null, { status: 400, statusText: "Bad Request" });
    // The bad text fails while the other three forms occupy the workers.
    await new Promise((resolve) => setTimeout(resolve, 10));
    return Response.json({
      data: { translations: [{ translatedText: `${text} (de)` }] },
    });
  });
  stubTranslationFetch(fetch);
  try {
    await expect(translateAndSave({ project, path })).rejects.toThrow(
      "400 Bad Request",
    );
    expect(fetch).toHaveBeenCalledTimes(6);
    expect(JSON.parse(read("de"))).toMatchObject({
      b_after: "After B (de)",
      c_after: "After C (de)",
    });
    expect(JSON.parse(read("de")).a_blocker).toBeUndefined();
    const saved = read("de");
    const reopened = await loadProjectFromDirectory({ path, fs });
    fetch.mockClear();
    try {
      await expect(
        translateAndSave({ project: reopened, path }),
      ).rejects.toThrow("400 Bad Request");
      expect(fetch).toHaveBeenCalledTimes(4);
      expect(read("de")).toBe(saved);
    } finally {
      await reopened.close();
    }
  } finally {
    await cleanup();
  }
});

test.each(["failed", "missing"] as const)(
  "a %s batch item does not stop batches beyond the initial four requests",
  async (failure) => {
    const project = await projectWithTextBundles(["en", "de"], 251);
    const { provider, calls } = fakeBatchProvider(async (args) => {
      const translatedTexts = Object.fromEntries(
        Object.entries(args.texts)
          .filter(([, { text }]) => text !== "Text 0")
          .map(([key, { text }]) => [key, `${text} (de)`]),
      );
      return failure === "failed" &&
        Object.values(args.texts).some(({ text }) => text === "Text 0")
        ? {
            ok: false,
            scope: "text",
            error: "Model refused Text 0",
            translatedTexts,
          }
        : { ok: true, translatedTexts };
    });
    try {
      await expect(
        translateCommandAction({ project, provider }),
      ).rejects.toThrow("Saved the 250 translations");
      expect(calls).toHaveLength(6);
      const bundles = await selectBundleNested(project.db).execute();
      expect(
        bundles.filter((bundle) =>
          bundle.messages.some((message) => message.locale === "de"),
        ),
      ).toHaveLength(250);
      expect(
        bundles
          .find((bundle) => bundle.id === "bundle0")
          ?.messages.map((message) => message.locale),
      ).toEqual(["en"]);
    } finally {
      await project.close();
    }
  },
);

test("a thrown error fails the run like a returned one", async () => {
  const project = await projectWithTextBundles(["en", "de"], 1);
  const provider = {
    translateText: async (): Promise<TranslateTextResult> => {
      throw new TypeError("fetch failed");
    },
  };
  try {
    await expect(
      translateCommandAction({ project, provider }),
    ).rejects.toThrowError(
      new MachineTranslateError("TypeError: fetch failed"),
    );
  } finally {
    await project.close();
  }
});

test("a batch answer with a placeholder that isn't one fails the run, keeping the others", async () => {
  const project = await projectWithTextBundles(["en", "de"], 3);
  const { provider } = fakeBatchProvider(async (args) => ({
    ok: true,
    translatedTexts: Object.fromEntries(
      Object.entries(args.texts).map(([key, { text }]) => [
        key,
        text === "Text 0"
          ? '<span class="notranslate">null</span>'
          : `${text} (de)`,
      ]),
    ),
  }));
  try {
    await expect(translateCommandAction({ project, provider })).rejects.toThrow(
      "SyntaxError: Not a placeholder: null\nSaved the 2 translations that came back. Run again to translate the rest.",
    );
  } finally {
    await project.close();
  }
});

test("a failed batch keeps the texts it did translate", async () => {
  const project = await projectWithTextBundles(["en", "de"], 3);
  const { provider } = fakeBatchProvider(async (args) => ({
    ok: false,
    error: "1 of 3 translations failed: model refused",
    translatedTexts: Object.fromEntries(
      Object.entries(args.texts)
        .filter(([, { text }]) => text !== "Text 0")
        .map(([key, { text }]) => [key, `${text} (de)`]),
    ),
  }));
  try {
    const thrown = await translateCommandAction({ project, provider }).then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(thrown).toBeInstanceOf(MachineTranslateError);
    expect((thrown as Error).message).toBe(
      "1 of 3 translations failed: model refused\nSaved the 2 translations that came back. Run again to translate the rest.",
    );
    const bundles = await selectBundleNested(project.db).execute();
    expect(
      Object.fromEntries(
        bundles.map((bundle) => [
          bundle.id,
          bundle.messages.map((message) => message.locale).sort(),
        ]),
      ),
    ).toEqual({
      bundle0: ["en"],
      bundle1: ["de", "en"],
      bundle2: ["de", "en"],
    });
  } finally {
    await project.close();
  }
});

test("a bundle without a source message is reported when a translation fails", async () => {
  const project = await projectWithTextBundles(["en", "de"], 1);
  // a bundle with a `de` message but no source message
  await insertBundleNested(project.db, {
    id: "orphan",
    messages: [
      {
        id: "orphan_de",
        bundle_id: "orphan",
        locale: "de",
        variants: [
          {
            id: "orphan_de",
            message_id: "orphan_de",
            pattern: [{ type: "text", value: "Waise" }],
          },
        ],
      },
    ],
  });
  const warn = vi.spyOn(log, "warn");
  const { provider } = fakeBatchProvider(async () => ({
    ok: false,
    error: "The batch failed.",
  }));
  try {
    await expect(
      translateCommandAction({ project, provider }),
    ).rejects.toThrowError(MachineTranslateError);
    expect(warn).toHaveBeenCalledWith("Some bundles could not be translated.");
  } finally {
    await project.close();
  }
});

test("the command prints a translation failure as is and exits with 1", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  skipRetryDelay();
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async () => unavailableResponse()),
  );
  const { path, cleanup } = await projectOnDisk({
    en: `{"alpha": "Alpha"}`,
    de: `{}`,
  });
  const error = vi.spyOn(log, "error");
  const exit = vi
    .spyOn(process, "exit")
    .mockImplementation(() => undefined as never);
  try {
    await translate.parseAsync(["--project", path, "--nobar"], {
      from: "user",
    });
    expect(error.mock.calls).toEqual([[SERVICE_UNAVAILABLE_ERROR]]);
    expect(exit).toHaveBeenCalledWith(1);
  } finally {
    await cleanup();
  }
});

/** A bundle with an English `one` and `*` of the plural `countPlural`. */
function pluralBundle(id: string): NewBundleNested {
  const variant = (value: string, text: string) => ({
    id: `${id}_en_${value}`,
    message_id: `${id}_en`,
    matches: [
      value === "*"
        ? { type: "catchall-match" as const, key: "countPlural" }
        : { type: "literal-match" as const, key: "countPlural", value },
    ],
    pattern: [{ type: "text" as const, value: text }],
  });
  return {
    id,
    declarations: [
      { type: "input-variable", name: "count" },
      {
        type: "local-variable",
        name: "countPlural",
        value: {
          type: "expression",
          arg: { type: "variable-reference", name: "count" },
          annotation: {
            type: "function-reference",
            name: "plural",
            options: [],
          },
        },
      },
    ],
    messages: [
      {
        id: `${id}_en`,
        bundle_id: id,
        locale: "en",
        selectors: [{ type: "variable-reference", name: "countPlural" }],
        variants: [variant("one", "One item"), variant("*", "Items")],
      },
    ],
  };
}

test("a long list of messages is shortened, and translations with other selectors are reported", async () => {
  const project = await projectWithTextBundles(["en", "ru", "ja"], 0);
  const ids = ["a", "b", "c", "d", "e", "f", "g"];
  for (const id of ids) {
    const bundle = pluralBundle(id);
    // a Japanese message without the plural, and with no text yet
    bundle.messages.push({
      id: `${id}_ja`,
      bundle_id: id,
      locale: "ja",
      selectors: [],
      variants: [
        {
          id: `${id}_ja_text`,
          message_id: `${id}_ja`,
          matches: [],
          pattern: [],
        },
      ],
    } as never);
    await insertBundleNested(project.db, bundle);
  }
  const warn = vi.spyOn(log, "warn");
  // without context, so Russian gets the source's forms and is reported
  const { provider } = fakeBatchProvider();
  try {
    await translateCommandAction({
      project,
      provider: { ...provider, supportsContext: false },
    });
    expect(warn.mock.calls).toEqual([
      [
        "Some plurals lack forms their language needs; add them by hand:\n" +
          "  ru (few, many): a, b, c, d, e, … and 2 more\n" +
          "Until then, whether those numbers fall back to another form depends on the message format: i18next, for example, shows the message key.\n" +
          "General Translation writes every form a language needs: https://inlang.com/m/2qj2w8pu/app-inlang-cli#machine-translate",
      ],
      [
        "Some translations choose their forms by other selectors than the source, such as none or no exact number, so the source's forms can't be added to them; translate them by hand:\n" +
          "  ja: a, b, c, d, e, … and 2 more",
      ],
    ]);
    const bundles = await selectBundleNested(project.db).selectAll().execute();
    for (const bundle of bundles) {
      expect(
        bundle.messages.find(
          (message: { locale: string }) => message.locale === "ja",
        )?.variants,
      ).toHaveLength(1);
    }
  } finally {
    await project.close();
  }
});

test("plurals that need forms the source lacks get the source's forms and are reported once, grouped by locale", async () => {
  const project = await projectWithTextBundles(
    ["en", "ru", "ar", "de", "x-foo"],
    0,
  );
  for (const id of ["cart", "items"]) {
    await insertBundleNested(project.db, pluralBundle(id));
  }
  const warn = vi.spyOn(log, "warn");
  // Google doesn't use context; a provider that does gets every form instead
  clearProviderEnv();
  vi.stubEnv("INLANG_GOOGLE_TRANSLATE_API_KEY", "google-key");
  vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
    Response.json({
      data: { translations: [{ translatedText: "Übersetzt" }] },
    }),
  );
  try {
    await translateCommandAction({ project });
    expect(warn.mock.calls).toEqual([
      [
        "Some plurals lack forms their language needs; add them by hand:\n" +
          "  ru (few, many): cart, items\n" +
          "  ar (zero, two, few, many): cart, items\n" +
          "Until then, whether those numbers fall back to another form depends on the message format: i18next, for example, shows the message key.\n" +
          "General Translation writes every form a language needs: https://inlang.com/m/2qj2w8pu/app-inlang-cli#machine-translate",
      ],
      ["Plural rules unknown for x-foo; copied the source's forms."],
    ]);
    // translated as before these were reported, rather than left out
    const bundles = await selectBundleNested(project.db).selectAll().execute();
    for (const bundle of bundles) {
      for (const locale of ["ru", "ar"]) {
        expect(
          bundle.messages.find(
            (message: { locale: string }) => message.locale === locale,
          )?.variants,
        ).toHaveLength(2);
      }
    }
  } finally {
    await project.close();
  }
});

test("General Translation, the default provider, gets every plural form", async () => {
  clearProviderEnv();
  vi.stubEnv("GT_API_KEY", "gt-key");
  // translates each text to itself
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_, init) => {
    const { requests } = JSON.parse(String(init!.body));
    return Response.json(
      Object.fromEntries(
        Object.entries<{ source: string }>(requests).map(([key, request]) => [
          key,
          { success: true, translation: request.source },
        ]),
      ),
    );
  });
  vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
  const { path, read, cleanup } = await projectOnDisk({
    en: `{"items": [{"declarations": ["input count", "local countPlural = count: plural"], "selectors": ["countPlural"], "match": {"countPlural=one": "One item", "countPlural=*": "Items"}}]}`,
    ru: `{}`,
  });
  try {
    await translate.parseAsync(["--project", path, "--nobar"], {
      from: "user",
    });
    expect(Object.keys(JSON.parse(read("ru")).items[0].match)).toEqual([
      "countPlural=one",
      "countPlural=few",
      "countPlural=many",
      "countPlural=*",
    ]);
  } finally {
    await cleanup();
  }
});

/**
 * Translates each text General Translation gets to itself, with
 * `GT_API_KEY` set; returns the texts of its requests.
 */
function answerGtRequests() {
  clearProviderEnv();
  vi.stubEnv("GT_API_KEY", "gt-key");
  vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
  const texts: unknown[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_, init) => {
    const { requests } = JSON.parse(String(init!.body));
    texts.push(...Object.values(requests));
    return Response.json(
      Object.fromEntries(
        Object.entries<{ source: string }>(requests).map(([key, request]) => [
          key,
          { success: true, translation: request.source },
        ]),
      ),
    );
  });
  return texts;
}

/**
 * `@generaltranslation/paraglide-js` as a dev dependency of the project, with
 * `compiler.js` as its compiler.
 */
function installParaglideCompiler(root: string, compiler: string) {
  fs.writeFileSync(
    nodePath.join(root, "package.json"),
    JSON.stringify({
      devDependencies: { "@generaltranslation/paraglide-js": "*" },
    }),
  );
  const directory = nodePath.join(
    root,
    "node_modules/@generaltranslation/paraglide-js",
  );
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(
    nodePath.join(directory, "package.json"),
    JSON.stringify({
      name: "@generaltranslation/paraglide-js",
      type: "module",
      exports: { "./compiler": "./compiler.js" },
    }),
  );
  fs.writeFileSync(nodePath.join(directory, "compiler.js"), compiler);
}

const usage = {
  before: "<nav>",
  target: `  <a href="/">{m["nav.home"]()}</a>`,
  after: "</nav>",
};

/** `count` numbered lines: `line 1`, `line 2`, … */
const lines = (count: number) =>
  Array.from({ length: count }, (_, index) => `line ${index + 1}`).join("\n");

test("General Translation gets the first 3 usages of each message in the metadata files, with 5 lines around each", async () => {
  const texts = answerGtRequests();
  const { path, cleanup } = await projectOnDisk({
    en: `{"greeting": "Hello", "nav": {"home": "Home"}}`,
    de: `{}`,
  });
  const long = { before: lines(7), target: usage.target, after: lines(7) };
  fs.writeFileSync(
    nodePath.join(nodePath.dirname(path), "messages/en.metadata.json"),
    JSON.stringify({
      nav: {
        home: {
          sourceCode: {
            "src/Footer.svelte": [long],
            "src/Nav.svelte": [usage, long, usage],
          },
        },
      },
    }),
  );
  const trimmed = {
    before: "line 3\nline 4\nline 5\nline 6\nline 7",
    target: usage.target,
    after: "line 1\nline 2\nline 3\nline 4\nline 5",
  };
  try {
    await translate.parseAsync(["--project", path, "--nobar"], {
      from: "user",
    });
    expect(texts).toEqual([
      { source: "Hello", metadata: { dataFormat: "STRING" } },
      {
        source: "Home",
        metadata: {
          dataFormat: "STRING",
          sourceCode: {
            "src/Footer.svelte": [trimmed],
            "src/Nav.svelte": [usage, trimmed],
          },
        },
      },
    ]);
  } finally {
    await cleanup();
  }
});

test("with @generaltranslation/paraglide-js in the project, its metadata files are written before translating", async () => {
  const texts = answerGtRequests();
  const { path, cleanup } = await projectOnDisk({
    en: `{"nav": {"home": "Home"}}`,
    de: `{}`,
  });
  installParaglideCompiler(
    nodePath.dirname(path),
    `import fs from "node:fs";
export async function collectContext({ root }) {
  fs.writeFileSync(
    root + "/messages/en.metadata.json",
    JSON.stringify({ nav: { home: { sourceCode: { "src/Nav.svelte": [${JSON.stringify(usage)}] } } } }),
  );
}`,
  );
  try {
    await translate.parseAsync(["--project", path, "--nobar"], {
      from: "user",
    });
    expect(texts).toEqual([
      {
        source: "Home",
        metadata: {
          dataFormat: "STRING",
          sourceCode: { "src/Nav.svelte": [usage] },
        },
      },
    ]);
  } finally {
    await cleanup();
  }
});

test("when @generaltranslation/paraglide-js fails, the run warns and translates without the source code", async () => {
  const texts = answerGtRequests();
  const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
  const { path, read, cleanup } = await projectOnDisk({
    en: `{"home": "Home"}`,
    de: `{}`,
  });
  installParaglideCompiler(
    nodePath.dirname(path),
    `export async function collectContext() {
  throw new Error("oxc-parser has no binary for this platform");
}`,
  );
  try {
    await translate.parseAsync(["--project", path, "--nobar"], {
      from: "user",
    });
    expect(warn).toHaveBeenCalledWith(
      "Couldn't collect the source code around each message's usages: oxc-parser has no binary for this platform",
    );
    expect(texts).toEqual([
      { source: "Home", metadata: { dataFormat: "STRING" } },
    ]);
    expect(JSON.parse(read("de")).home).toBe("Home");
  } finally {
    await cleanup();
  }
});

test("General Translation's spellings of a placeholder and a tag are saved as the source's", async () => {
  clearProviderEnv();
  vi.stubEnv("GT_API_KEY", "gt-key");
  const sources: string[] = [];
  // answers with the spaces GT's check accepts: `{ name }`, `</link >`
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_, init) => {
    const { requests } = JSON.parse(String(init!.body));
    return Response.json(
      Object.fromEntries(
        Object.entries<{ source: string }>(requests).map(([key, request]) => {
          sources.push(request.source);
          const translation = request.source
            .replace("Hi", "Hallo")
            .replace("{name}", "{ name }")
            .replace("</link>", "</link >");
          return [key, { success: true, translation }];
        }),
      ),
    );
  });
  vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
  const { path, read, cleanup } = await projectOnDisk({
    en: `{"greeting": "Hi { name }, {#link}read this{/link}"}`,
    de: `{}`,
  });
  try {
    await translate.parseAsync(["--project", path, "--nobar"], {
      from: "user",
    });
    expect(sources).toEqual(["Hi {name}, <link>read this</link>"]);
    expect(JSON.parse(read("de")).greeting).toBe(
      "Hallo { name }, {#link}read this{/link}",
    );
  } finally {
    await cleanup();
  }
});

/** `{name}` as a placeholder of a pattern. */
const name = {
  type: "expression" as const,
  arg: { type: "variable-reference" as const, name: "name" },
};

/** Removes the placeholders the provider gets as `notranslate` spans. */
const dropPlaceholders = (text: string) =>
  text.replace(/<span class="notranslate">[^<]*<\/span>/g, "");

test("rejected translations are reported by bundle and locale, the others are saved, and the run fails", async () => {
  const project = await projectWithTextBundles(["en", "de", "fr"], 0);
  // a plural with two forms and a text, each using {name}
  const cart = pluralBundle("cart");
  cart.declarations!.push({ type: "input-variable", name: "name" });
  const items = textBundle("items", "Items of ");
  for (const variant of [
    ...cart.messages[0]!.variants,
    ...items.messages[0]!.variants,
  ]) {
    variant.pattern!.push(name);
  }
  await insertBundleNested(project.db, cart);
  await insertBundleNested(project.db, items);
  await insertBundleNested(project.db, textBundle("title", "Title"));
  // drops the placeholders in German, and French "Title" comes back empty
  const { provider } = fakeBatchProvider(async (args) => ({
    ok: true,
    translatedTexts: Object.fromEntries(
      Object.entries(args.texts).map(([key, { text }]) => [
        key,
        args.targetLocale === "de"
          ? dropPlaceholders(text)
          : text === "Title"
            ? ""
            : `${text} (${args.targetLocale})`,
      ]),
    ),
  }));
  try {
    const thrown = await translateCommandAction({ project, provider }).then(
      () => undefined,
      (error: unknown) => error,
    );
    expect((thrown as Error).message).toBe(
      "Some translations weren't saved: they came back empty, or their placeholders don't match the source's:\n" +
        "  de: cart ({name}), items ({name})\n" +
        "  fr: title (empty)\n" +
        "Saved the 4 translations that came back intact. Run again to translate the rest.",
    );
    const bundles = await selectBundleNested(project.db).execute();
    expect(
      Object.fromEntries(
        bundles.map((bundle) => [
          bundle.id,
          bundle.messages.map((message) => message.locale).sort(),
        ]),
      ),
    ).toEqual({
      cart: ["en", "fr"],
      items: ["en", "fr"],
      title: ["de", "en"],
    });
  } finally {
    await project.close();
  }
});

/**
 * Unsets every variable that selects a provider, including GT keys such as
 * `VITE_GT_DEV_API_KEY` from the developer's shell, which would otherwise
 * reach General Translation's API, and those of a coding agent running the
 * tests, which would otherwise fail unconfigured runs.
 */
function clearProviderEnv() {
  for (const name of Object.keys(process.env)) {
    if (/^INLANG_|GT_(DEV_)?API_KEY$|GT_PROJECT_ID$/.test(name))
      vi.stubEnv(name, "");
  }
  for (const name of CODING_AGENT_ENV) vi.stubEnv(name, "");
}

test.each([
  { stdinTTY: false, stdoutTTY: true, ci: "", asks: false },
  { stdinTTY: true, stdoutTTY: false, ci: "", asks: false },
  { stdinTTY: true, stdoutTTY: true, ci: "", asks: true },
  { stdinTTY: true, stdoutTTY: true, ci: "1", asks: false },
])(
  "unconfigured runs translate unattended and ask only at a terminal (%o)",
  async ({ stdinTTY, stdoutTTY, ci, asks }) => {
    clearProviderEnv();
    vi.stubEnv("CI", ci);
    vi.stubEnv("DISPLAY", undefined);
    vi.stubEnv("WAYLAND_DISPLAY", undefined);
    const restoreTTY = [
      stubIsTTY(process.stdin, stdinTTY),
      stubIsTTY(process.stdout, stdoutTTY),
    ];
    // Ctrl+C or Esc at the sign-in question, which consola's types leave out
    const prompt = vi
      .spyOn(log, "prompt")
      .mockResolvedValue(undefined as never);
    vi.spyOn(log, "log").mockImplementation(() => undefined);
    const fetch = vi.fn().mockImplementation(async () =>
      Response.json({
        data: { translations: [{ translatedText: "Alpha DE" }] },
      }),
    );
    vi.stubGlobal("fetch", fetch);
    const { path, read, cleanup } = await projectOnDisk({
      en: `{"alpha": "Alpha"}`,
      de: `{}`,
    });
    const root = nodePath.dirname(path);
    vi.stubEnv("PATH", nodePath.join(root, "no-npx"));
    const error = vi.spyOn(log, "error");
    const exit = vi
      .spyOn(process, "exit")
      .mockImplementation(() => undefined as never);
    const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
    Object.defineProperty(process, "platform", { value: "linux" });
    try {
      await translate.parseAsync(["--project", path, "--nobar"], {
        from: "user",
      });
      expect(prompt).toHaveBeenCalledTimes(asks ? 1 : 0);
      expect(exit).toHaveBeenCalledWith(asks ? 1 : 0);
      const requests = fetch.mock.calls.filter(([url]) =>
        String(url).startsWith("https://"),
      );
      if (asks) {
        expect(error.mock.calls).toEqual([
          [
            `No translation provider. Run again to sign in to General Translation, or bring your own key: ${BYOK_URL}`,
          ],
        ]);
        expect(requests).toEqual([]);
        expect(JSON.parse(read("de"))).toEqual({});
      } else {
        expect(error).not.toHaveBeenCalled();
        expect(requests).toHaveLength(1);
        expect(String(requests[0]![0])).toMatch(
          /^https:\/\/translate\.demosjarco\.dev\//,
        );
        expect(JSON.parse(read("de"))).toMatchObject({ alpha: "Alpha DE" });
        expect(fs.existsSync(nodePath.join(root, ".env.local"))).toBe(false);
        expect(fs.existsSync(nodePath.join(root, "gt.config.json"))).toBe(
          false,
        );
      }
    } finally {
      Object.defineProperty(process, "platform", platform);
      for (const restore of restoreTTY) restore();
      await cleanup();
    }
  },
);

function stubIsTTY(
  stream: NodeJS.ReadStream | NodeJS.WriteStream,
  value: boolean,
) {
  const original = Object.getOwnPropertyDescriptor(stream, "isTTY");
  Object.defineProperty(stream, "isTTY", { value, configurable: true });
  return () => {
    if (original) Object.defineProperty(stream, "isTTY", original);
    else delete (stream as { isTTY?: boolean }).isTTY;
  };
}

test("a run with nothing to translate needs no provider and reports what it skipped", async () => {
  // would fail for the missing key if the provider were resolved
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "google");
  vi.stubEnv("INLANG_GOOGLE_TRANSLATE_API_KEY", "");
  const project = await projectWithTextBundles(["en", "ru"], 0);
  // a Russian plural of an English text, skipped instead of expanded
  const items = textBundle("items", "Items");
  const {
    declarations,
    messages: [plural],
  } = pluralBundle("plural");
  await insertBundleNested(project.db, {
    ...items,
    declarations,
    messages: [
      ...items.messages,
      { ...plural!, bundle_id: "items", locale: "ru" },
    ],
  });
  const warn = vi.spyOn(log, "warn");
  try {
    expect(await translateCommandAction({ project })).toEqual({
      translated: 0,
      bundles: 1,
    });
    expect(warn.mock.calls).toEqual([
      [
        "Some plurals lack forms their language needs; add them by hand:\n" +
          "  ru (few, many): items\n" +
          "Until then, whether those numbers fall back to another form depends on the message format: i18next, for example, shows the message key.",
      ],
      [
        "Some translations choose their forms by other selectors than the source, such as none or no exact number, so the source's forms can't be added to them; translate them by hand:\n" +
          "  ru: items",
      ],
    ]);
  } finally {
    await project.close();
  }
});

test("a failed request and rejected translations are reported in one error", async () => {
  const project = await projectWithTextBundles(["en", "de"], 2);
  const items = textBundle("items", "Items of ");
  items.messages[0]!.variants[0]!.pattern!.push(name);
  await insertBundleNested(project.db, items);
  const { provider } = fakeBatchProvider(async (args) => ({
    ok: false,
    error: "1 of 3 translations failed: model refused",
    translatedTexts: Object.fromEntries(
      Object.entries(args.texts)
        .filter(([, { text }]) => text !== "Text 0")
        .map(([key, { text }]) => [key, `${dropPlaceholders(text)} (de)`]),
    ),
  }));
  try {
    const thrown = await translateCommandAction({ project, provider }).then(
      () => undefined,
      (error: unknown) => error,
    );
    expect((thrown as Error).message).toBe(
      "1 of 3 translations failed: model refused\n" +
        "Some translations weren't saved: they came back empty, or their placeholders don't match the source's:\n" +
        "  de: items ({name})\n" +
        "Saved the 1 translation that came back intact. Run again to translate the rest.",
    );
  } finally {
    await project.close();
  }
});

test("a provider without context that finds nothing to translate starts no translation", async () => {
  // Russian needs forms the English plural lacks: missing with context. It
  // has the source's forms, all a provider without context could add.
  const project = await projectWithTextBundles(["en", "ru"], 0);
  const bundle = pluralBundle("items");
  const [en] = bundle.messages;
  await insertBundleNested(project.db, {
    ...bundle,
    description: "How many items are in the cart",
    messages: [
      en!,
      {
        ...en!,
        id: "items_ru",
        locale: "ru",
        variants: en!.variants.map((variant) => ({
          ...variant,
          id: `${variant.id}_ru`,
          message_id: "items_ru",
          pattern: [{ type: "text" as const, value: "Товары" }],
        })),
      },
    ],
  });
  const start = vi.spyOn(progressBar.SingleBar.prototype, "start");
  const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
  const { provider, calls } = fakeBatchProvider();
  try {
    expect(
      await translateCommandAction({
        project,
        provider: { ...provider, supportsContext: false },
      }),
    ).toEqual({ translated: 0, bundles: 1 });
    expect(start).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
    // Only the incomplete plural, not that descriptions aren't used.
    expect(warn.mock.calls).toEqual([
      [
        "Some plurals lack forms their language needs; add them by hand:\n" +
          "  ru (few, many): items\n" +
          "Until then, whether those numbers fall back to another form depends on the message format: i18next, for example, shows the message key.\n" +
          "General Translation writes every form a language needs: https://inlang.com/m/2qj2w8pu/app-inlang-cli#machine-translate",
      ],
    ]);
  } finally {
    await project.close();
  }
});

test.each([
  {
    supportsContext: false,
    description: "A greeting on the home page",
    warnings: [
      [
        "The selected translation provider doesn't use bundle descriptions as context.",
      ],
    ],
  },
  {
    supportsContext: true,
    description: "A greeting on the home page",
    warnings: [],
  },
])(
  "warns only when the provider ignores bundle descriptions (supportsContext: $supportsContext, description: $description)",
  async ({ supportsContext, description, warnings }) => {
    const project = await projectWithTextBundles(["en", "de"], 0);
    await insertBundleNested(project.db, {
      ...textBundle("hello", "Hello"),
      description,
    });
    const warn = vi.spyOn(log, "warn").mockImplementation(() => undefined);
    const { provider } = fakeBatchProvider();
    try {
      await translateCommandAction({
        project,
        provider: { ...provider, supportsContext },
      });
      expect(warn.mock.calls).toEqual(warnings);
    } finally {
      await project.close();
    }
  },
);

test("a failed save still lists the rejected translations, without what it saved", async () => {
  vi.stubEnv("INLANG_MACHINE_TRANSLATE_PROVIDER", "demosjarco");
  const { project, path, read, cleanup } = await projectOnDisk({
    en: `{"alpha": "Alpha", "beta": "Beta"}`,
    de: `{}`,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async (url: string) => {
      const query = new URL(url).searchParams;
      const text = query.get("q") === "Beta" ? "" : `${query.get("q")} (de)`;
      return Response.json({
        data: { translations: [{ translatedText: text }] },
      });
    }),
  );
  const de = nodePath.join(path, "../messages/de.json");
  fs.chmodSync(de, 0o444);
  try {
    const error = await translateAndSave({ project, path }).catch(
      (error: unknown) => error as Error,
    );
    expect((error as Error).message).toMatch(
      /^Some translations weren't saved: .*\n {2}de: beta \(empty\)\nThe translations couldn't be saved: .*EACCES/,
    );
    expect((error as Error).message).not.toContain("Saved the");
    expect(read("de")).toBe(`{}`);
  } finally {
    fs.chmodSync(de, 0o644);
    await cleanup();
  }
});

/** A Russian message with neither selectors nor forms, such as an editor adds. */
function withEmptyRussianMessage(bundle: NewBundleNested): NewBundleNested {
  bundle.messages.push({
    id: `${bundle.id}_ru`,
    bundle_id: bundle.id,
    locale: "ru",
    selectors: [],
    variants: [],
  } as never);
  return bundle;
}

const russianMessage = async (project: { db: any }, id: string) =>
  (await selectBundleNested(project.db).selectAll().execute())
    .find((bundle: { id: string }) => bundle.id === id)
    ?.messages.find((message: { locale: string }) => message.locale === "ru");

test("a translation without forms gets the source's selectors with its forms, and is reported", async () => {
  const project = await projectWithTextBundles(["en", "ru"], 0);
  await insertBundleNested(
    project.db,
    withEmptyRussianMessage(pluralBundle("cart")),
  );
  const warn = vi.spyOn(log, "warn");
  const { provider } = fakeBatchProvider();
  try {
    await translateCommandAction({
      project,
      // without context, so Russian gets the source's forms and is reported
      provider: { ...provider, supportsContext: false },
    });
    expect(warn.mock.calls).toEqual([
      [
        "Some plurals lack forms their language needs; add them by hand:\n" +
          "  ru (few, many): cart\n" +
          "Until then, whether those numbers fall back to another form depends on the message format: i18next, for example, shows the message key.\n" +
          "General Translation writes every form a language needs: https://inlang.com/m/2qj2w8pu/app-inlang-cli#machine-translate",
      ],
    ]);
    const ru = await russianMessage(project, "cart");
    expect(ru.id).toBe("cart_ru");
    // without them, its forms would match on a selector it doesn't have
    expect(ru.selectors).toEqual([
      { type: "variable-reference", name: "countPlural" },
    ]);
    // the source's forms, in its order
    const [bundle] = await selectBundleNested(project.db).selectAll().execute();
    const en = bundle.messages.find(
      (message: { locale: string }) => message.locale === "en",
    );
    type Variant = { matches: unknown; pattern: Array<{ value: string }> };
    expect(
      ru.variants.map((variant: Variant) => [variant.matches, variant.pattern]),
    ).toEqual(
      en.variants.map((variant: Variant) => [
        variant.matches,
        [{ type: "text", value: `${variant.pattern[0]!.value} (ru)` }],
      ]),
    );
  } finally {
    await project.close();
  }
});

test("a message isn't created, or filled, without all its translations, and isn't reported then", async () => {
  const project = await projectWithTextBundles(["en", "ru"], 0);
  const withCatchAll = (bundle: NewBundleNested, text: string) => {
    bundle.messages[0]!.variants[1]!.pattern = [{ type: "text", value: text }];
    return bundle;
  };
  // no Russian message
  await insertBundleNested(
    project.db,
    withCatchAll(pluralBundle("cart"), "Carts"),
  );
  // a Russian message without forms
  await insertBundleNested(
    project.db,
    withEmptyRussianMessage(withCatchAll(pluralBundle("bag"), "Bags")),
  );
  await insertBundleNested(project.db, pluralBundle("items"));
  const warn = vi.spyOn(log, "warn");
  const { provider } = fakeBatchProvider(async (args) => {
    const translatedTexts = Object.fromEntries(
      Object.entries(args.texts)
        .filter(([, { text }]) => text !== "Carts" && text !== "Bags")
        .map(([key, { text }]) => [key, `${text} (${args.targetLocale})`]),
    );
    return {
      ok: false,
      scope: "text",
      error: "Carts and Bags failed",
      translatedTexts,
    };
  });
  try {
    await expect(
      translateCommandAction({
        project,
        // without context, so Russian gets the source's forms and is reported
        provider: { ...provider, supportsContext: false },
      }),
    ).rejects.toThrow("Carts and Bags failed");
    // only the message that was created lacks forms
    expect(warn.mock.calls).toEqual([
      [
        "Some plurals lack forms their language needs; add them by hand:\n" +
          "  ru (few, many): items\n" +
          "Until then, whether those numbers fall back to another form depends on the message format: i18next, for example, shows the message key.\n" +
          "General Translation writes every form a language needs: https://inlang.com/m/2qj2w8pu/app-inlang-cli#machine-translate",
      ],
    ]);
    expect(await russianMessage(project, "cart")).toBeUndefined();
    expect(await russianMessage(project, "bag")).toMatchObject({
      selectors: [],
      variants: [],
    });
    expect((await russianMessage(project, "items")).variants).toHaveLength(2);
  } finally {
    await project.close();
  }
});

test("unknown plural rules aren't reported for a message that isn't created", async () => {
  const project = await projectWithTextBundles(["en", "x-foo"], 0);
  const cart = pluralBundle("cart");
  cart.messages[0]!.variants[1]!.pattern = [{ type: "text", value: "Carts" }];
  await insertBundleNested(project.db, cart);
  const warn = vi.spyOn(log, "warn");
  const { provider } = fakeBatchProvider(async (args) => ({
    ok: false,
    scope: "text",
    error: "Carts failed",
    translatedTexts: Object.fromEntries(
      Object.entries(args.texts)
        .filter(([, { text }]) => text !== "Carts")
        .map(([key, { text }]) => [key, `${text} (${args.targetLocale})`]),
    ),
  }));
  try {
    await expect(translateCommandAction({ project, provider })).rejects.toThrow(
      "Carts failed",
    );
    // nothing was copied
    expect(warn).not.toHaveBeenCalled();
  } finally {
    await project.close();
  }
});

test("a failed write keeps the plural report", async () => {
  const project = await projectWithTextBundles(["en", "ru"], 0);
  await insertBundleNested(project.db, pluralBundle("cart"));
  const warn = vi.spyOn(log, "warn");
  vi.spyOn(project.db, "insertInto").mockImplementation(() => {
    throw new Error("database is locked");
  });
  const { provider } = fakeBatchProvider();
  try {
    await expect(
      translateCommandAction({
        project,
        // without context, so Russian gets the source's forms and is reported
        provider: { ...provider, supportsContext: false },
      }),
    ).rejects.toThrow("database is locked");
    expect(warn.mock.calls).toEqual([
      [
        "Some plurals lack forms their language needs; add them by hand:\n" +
          "  ru (few, many): cart\n" +
          "Until then, whether those numbers fall back to another form depends on the message format: i18next, for example, shows the message key.\n" +
          "General Translation writes every form a language needs: https://inlang.com/m/2qj2w8pu/app-inlang-cli#machine-translate",
      ],
    ]);
  } finally {
    vi.restoreAllMocks();
    await project.close();
  }
});

test("a new message with a rejected translation isn't created, and isn't reported then", async () => {
  const project = await projectWithTextBundles(["en", "ru"], 0);
  const withCatchAll = (bundle: NewBundleNested, text: string) => {
    bundle.messages[0]!.variants[1]!.pattern = [{ type: "text", value: text }];
    return bundle;
  };
  await insertBundleNested(
    project.db,
    withCatchAll(pluralBundle("cart"), "Carts"),
  );
  // a Russian message that exists, with its `one`
  const bag = withCatchAll(pluralBundle("bag"), "Bags");
  bag.messages.push({
    id: "bag_ru",
    bundle_id: "bag",
    locale: "ru",
    selectors: bag.messages[0]!.selectors,
    variants: [
      {
        id: "bag_ru_one",
        message_id: "bag_ru",
        matches: bag.messages[0]!.variants[0]!.matches,
        pattern: [{ type: "text", value: "Сумка" }],
      },
    ],
  } as never);
  await insertBundleNested(project.db, bag);
  await insertBundleNested(project.db, pluralBundle("items"));
  const warn = vi.spyOn(log, "warn");
  // "Carts" and "Bags" come back empty, so they are rejected
  const { provider } = fakeBatchProvider(async (args) => ({
    ok: true,
    translatedTexts: Object.fromEntries(
      Object.entries(args.texts).map(([key, { text }]) => [
        key,
        text === "Carts" || text === "Bags"
          ? ""
          : `${text} (${args.targetLocale})`,
      ]),
    ),
  }));
  try {
    await expect(
      translateCommandAction({
        project,
        // without context, so Russian gets the source's forms and is reported
        provider: { ...provider, supportsContext: false },
      }),
    ).rejects.toThrow("Some translations weren't saved");
    // the message that exists is still reported; the one not created isn't
    expect(warn.mock.calls).toEqual([
      [
        "Some plurals lack forms their language needs; add them by hand:\n" +
          "  ru (few, many): bag, items\n" +
          "Until then, whether those numbers fall back to another form depends on the message format: i18next, for example, shows the message key.\n" +
          "General Translation writes every form a language needs: https://inlang.com/m/2qj2w8pu/app-inlang-cli#machine-translate",
      ],
    ]);
    expect(await russianMessage(project, "cart")).toBeUndefined();
    expect((await russianMessage(project, "bag")).variants).toHaveLength(1);
  } finally {
    await project.close();
  }
});

test("with a provider that uses context, a translation without forms gets every form and the source's selectors", async () => {
  const project = await projectWithTextBundles(["en", "ru"], 0);
  await insertBundleNested(
    project.db,
    withEmptyRussianMessage(pluralBundle("cart")),
  );
  const { provider } = fakeBatchProvider();
  try {
    await translateCommandAction({ project, provider });
    const ru = await russianMessage(project, "cart");
    expect(ru.id).toBe("cart_ru");
    expect(ru.selectors).toEqual([
      { type: "variable-reference", name: "countPlural" },
    ]);
    expect(
      ru.variants.map(
        (variant: { matches: Array<{ value?: string }> }) =>
          variant.matches[0]!.value ?? "*",
      ),
    ).toEqual(["one", "few", "many", "*"]);
  } finally {
    await project.close();
  }
});

test.each([
  [
    "--no-browser",
    { browser: false, platform: "darwin" as const, env: {} },
    true,
  ],
  [
    "Linux without a display, as over SSH or in a container",
    { browser: true, platform: "linux" as const, env: {} },
    true,
  ],
  [
    "CI",
    { browser: true, platform: "darwin" as const, env: { CI: "1" } },
    true,
  ],
  [
    "Linux with a display",
    { browser: true, platform: "linux" as const, env: { DISPLAY: ":0" } },
    false,
  ],
  ["macOS", { browser: true, platform: "darwin" as const, env: {} }, false],
])("signs in with a code for %s: %s", (_, args, expected) => {
  expect(signInWithCode({ ...args, isTTY: true })).toBe(expected);
});

test("translate has a --no-browser option", () => {
  expect(
    translate.options.find((option) => option.long === "--no-browser"),
  ).toBeDefined();
});

test.each([
  ["gt", "Machine translation needs a General Translation API key."],
  ["azure", 'Unsupported --provider value: "azure".'],
])(
  "--provider %s in CI without a key fails instead of using the community service",
  async (providerName, message) => {
    clearProviderEnv();
    vi.stubEnv("CI", "1");
    const restoreTTY = [
      stubIsTTY(process.stdin, false),
      stubIsTTY(process.stdout, false),
    ];
    vi.spyOn(log, "info").mockImplementation(() => undefined);
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { path, read, cleanup } = await projectOnDisk({
      en: `{"alpha": "Alpha"}`,
      de: `{}`,
    });
    vi.stubEnv("PATH", nodePath.join(nodePath.dirname(path), "no-npx"));
    const error = vi.spyOn(log, "error").mockImplementation(() => undefined);
    const exit = vi
      .spyOn(process, "exit")
      .mockImplementation(() => undefined as never);
    try {
      await translate.parseAsync(
        ["--project", path, "--nobar", "--provider", providerName],
        { from: "user" },
      );
      expect(exit).toHaveBeenCalledWith(1);
      expect(String(error.mock.calls[0]?.[0])).toContain(message);
      expect(
        fetch.mock.calls.filter(([url]) =>
          String(url).includes("translate.demosjarco.dev"),
        ),
      ).toEqual([]);
      expect(JSON.parse(read("de"))).toEqual({});
    } finally {
      // commander keeps option values between parses
      translate.setOptionValue("provider", undefined);
      for (const restore of restoreTTY) restore();
      await cleanup();
    }
  },
);
