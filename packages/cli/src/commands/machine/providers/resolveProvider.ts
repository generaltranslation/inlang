import nodePath from "node:path";
import type { ProjectSettings } from "@inlang/sdk";
import { version } from "../../../../package.json";
import { log } from "../../../utilities/log.js";
import { createDeepLTranslateProvider } from "./deepl.js";
import { createGoogleTranslateProvider } from "./google.js";
import { createDemosjarcoTranslateProvider } from "./demosjarco.js";
import {
  createGtTranslateProvider,
  GT_API_URL,
  GT_DASHBOARD_URL,
} from "./gt.js";
import {
  appendToEnvLocal,
  envLocalProblem,
  findGtProjectId,
  isNetworkFailure,
  projectIdMismatch,
  readEnvFiles,
  readGtConfigProjectId,
  readGtCredentials,
  shareGtProjectId,
  signInToGt,
} from "./gtSignIn.js";
import { createOpenAITranslateProvider } from "./openai.js";
import type {
  AnyMachineTranslateProvider,
  MachineTranslateProvider,
} from "./types.js";

export const PROVIDER_ENV = "INLANG_MACHINE_TRANSLATE_PROVIDER";
export const GOOGLE_API_KEY_ENV = "INLANG_GOOGLE_TRANSLATE_API_KEY";
export const DEEPL_API_KEY_ENV = "INLANG_DEEPL_API_KEY";
export const OPENAI_API_KEY_ENV = "INLANG_OPENAI_API_KEY";
export const OPENAI_MODEL_ENV = "INLANG_OPENAI_MODEL";
export const OPENAI_REASONING_EFFORT_ENV = "INLANG_OPENAI_REASONING_EFFORT";
export const DEMOSJARCO_MODEL_ENV = "DEMOSJARCO_TRANSLATE_MODEL";
export const DEMOSJARCO_ZDR_ENV = "DEMOSJARCO_TRANSLATE_ZDR";

export type MachineTranslateProviderName =
  | "google"
  | "deepl"
  | "openai"
  | "gt"
  | "demosjarco";

const BYOK_URL = "https://inlang.com/m/2qj2w8pu/app-inlang-cli/byok";
export const GT_SETUP_URL =
  "https://inlang.com/m/2qj2w8pu/app-inlang-cli#machine-translate";
const DEEPL_DOCS_URL =
  "https://developers.deepl.com/docs/getting-started/quickstart";

/**
 * An error whose message is for the user as is: the command prints it
 * without a stack trace. When translations failed or were rejected,
 * `translated` translations came back intact and were added to the project.
 */
export class MachineTranslateError extends Error {
  override name = "MachineTranslateError";
  constructor(
    message: string,
    readonly translated = 0,
  ) {
    super(message);
  }
}

type Env = Record<string, string | undefined>;

/**
 * Variables coding agents set in the shells they run commands in: Claude
 * Code, Cursor, Gemini CLI and Codex.
 */
export const CODING_AGENT_ENV = [
  "CLAUDECODE",
  "CURSOR_AGENT",
  "GEMINI_CLI",
  "CODEX_THREAD_ID",
];

/** Whether a coding agent runs this command, as opposed to a person or CI. */
export function isCodingAgent(env: Env): boolean {
  return CODING_AGENT_ENV.some((name) => env[name]?.trim());
}

/**
 * What a run that can't reach General Translation was doing, for an agent to
 * ask for network access: all that leaves the repository. Translation sends
 * the code around a message's usages too, where Paraglide JS records them.
 */
const SENDS_MESSAGES =
  "sends the messages to translate, with snippets of the code around their usages, to General Translation";
const TRANSLATE_NETWORK = {
  purpose: SENDS_MESSAGES,
  hosts: new URL(GT_API_URL).host,
};
/** Sign-in goes on to translate. Its server is GT_AUTH_URL's, as the auth package's is. */
function signInNetwork(env: Env) {
  let authHost = new URL(GT_DASHBOARD_URL).host;
  try {
    if (env.GT_AUTH_URL?.trim()) authHost = new URL(env.GT_AUTH_URL).host;
  } catch {
    // The sign-in reports an invalid GT_AUTH_URL itself.
  }
  return {
    purpose: `signs the user in to General Translation, saves a key that can only translate, then ${SENDS_MESSAGES}`,
    hosts: `${authHost} and ${new URL(GT_API_URL).host}`,
  };
}

/**
 * What a coding agent should do when General Translation can't be reached:
 * its sandbox may block network access. Every agent hears what the command
 * sends and where, which the user or an approval reviewer needs to allow it.
 * Codex says in its environment that its sandbox blocks network access, so it
 * gets the step to take; other agents get the condition. Nothing for a person
 * or CI.
 */
export function blockedNetworkHint(
  env: Env,
  { purpose, hosts }: { purpose: string; hosts: string },
): string | undefined {
  if (env.CODEX_SANDBOX_NETWORK_DISABLED?.trim()) {
    return `Codex's sandbox blocks network access for this command. Run it again with network access: request escalated permissions, and say that it ${purpose}. It connects to ${hosts}.`;
  }
  if (isCodingAgent(env)) {
    return `If your sandbox blocks network access, run this command again with access to ${hosts}: it ${purpose}.`;
  }
  return undefined;
}

const PROVIDER_NAMES: readonly MachineTranslateProviderName[] = [
  "google",
  "deepl",
  "openai",
  "gt",
  "demosjarco",
];

/**
 * Validates a provider name from `INLANG_MACHINE_TRANSLATE_PROVIDER` or
 * `--provider`. `source` names where it came from in the error. Returns
 * undefined for a blank value.
 */
export function parseMachineTranslateProviderName(
  raw: string | undefined,
  source: string = PROVIDER_ENV,
): MachineTranslateProviderName | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  const providerName = trimmed.toLowerCase() as MachineTranslateProviderName;
  if (!PROVIDER_NAMES.includes(providerName)) {
    throw new MachineTranslateError(
      [
        `Unsupported ${source} value: "${raw}".`,
        `Supported values: ${PROVIDER_NAMES.join(", ")}.`,
      ].join("\n"),
    );
  }
  return providerName;
}

/**
 * Determines which provider to use.
 *
 * When `INLANG_MACHINE_TRANSLATE_PROVIDER` is set (by the shell, `--provider`
 * or an env file), that provider is used. When
 * it is unset, an already-configured BYOK provider (Google, DeepL or OpenAI)
 * is used if its API key is present; otherwise General Translation.
 */
function resolveMachineTranslateProviderName(
  env: Env,
): MachineTranslateProviderName {
  const providerName = parseMachineTranslateProviderName(env[PROVIDER_ENV]);
  if (providerName) return providerName;

  // No provider configured: prefer a BYOK provider whose key is already set.
  if (env[GOOGLE_API_KEY_ENV]) {
    return "google";
  }
  if (env[DEEPL_API_KEY_ENV]) {
    return "deepl";
  }
  if (env[OPENAI_API_KEY_ENV]) {
    return "openai";
  }
  return "gt";
}

export async function resolveMachineTranslateProvider(args: {
  env: Env;
  /** The project.inlang path. General Translation credentials, and a choice of community translation, are read from and saved to the folder that contains it. */
  projectPath: string;
  settings: ProjectSettings;
  /** Whether the user can be asked to sign in. */
  interactive: boolean;
  /** Sign in with a code instead of a browser on this machine. */
  noBrowser?: boolean;
  /**
   * `--no-browser` was passed: outside a terminal too, sign in to General
   * Translation with a code, as `gt login --no-browser` does. Coding agents
   * sign in this way.
   */
  noBrowserRequested?: boolean;
  /**
   * `--provider`: the project's provider, committed in the command (as in a
   * package.json script). The shell's `INLANG_MACHINE_TRANSLATE_PROVIDER`
   * overrides it on one machine; it overrides the setting in .env.local and
   * .env.
   */
  provider?: string;
  signIn?: typeof signInToGt;
}): Promise<AnyMachineTranslateProvider> {
  const dir = nodePath.dirname(nodePath.resolve(args.projectPath));
  const fileEnv = await readEnvFiles(dir);
  const env = { ...fileEnv, ...args.env };
  // The provider setting comes first, wherever it is set (the shell over
  // --provider over .env.local over .env); only without one does an API key
  // choose. A typo in --provider fails even where the shell overrides it.
  const providerFromShell = args.env[PROVIDER_ENV]?.trim();
  const providerFromFlag = parseMachineTranslateProviderName(
    args.provider,
    "--provider",
  );
  env[PROVIDER_ENV] =
    providerFromShell || providerFromFlag || fileEnv[PROVIDER_ENV];
  const providerName = resolveMachineTranslateProviderName(env);
  if (providerName !== "gt") return resolveNamedProvider(providerName, env);

  // Keep GT keys paired with project IDs from the same source.
  const found = await readGtCredentials({ env: args.env, dir });
  let credentials: { apiKey: string; projectId?: string };
  if (found) {
    // As gt does: a key for another project would translate into that one.
    const configured = await readGtConfigProjectId(dir).catch(configError);
    if (configured && found.projectId && found.projectId !== configured) {
      throw new MachineTranslateError(
        projectIdMismatch(configured, found.source, found.projectId),
      );
    }
    credentials = found;
  } else {
    // A project that chose GT, by name or with a project ID (a committed
    // gt.config.json), never sends its text to another service: not when a
    // CI secret is missing, as in a pull request from a fork, nor when a
    // teammate without a key would pick another service in the menu.
    const projectChoseGt =
      Boolean(env[PROVIDER_ENV]?.trim()) ||
      Boolean(await findGtProjectId(dir, env).catch(configError));
    // An agent acts on steps in an error but not on a link in a notice or a
    // menu, so it gets the choice a person gets in a terminal, through the
    // user: also with a terminal, and with --no-browser, which would sign in.
    if (!projectChoseGt && isCodingAgent(args.env)) {
      throw await agentChoiceError(dir);
    }
    // An agent in a terminal can't answer a menu either, so after it chose
    // GT it gets the steps a run without a terminal gets.
    const interactive = args.interactive && !isCodingAgent(args.env);
    if (!projectChoseGt && !interactive && !args.noBrowserRequested) {
      // Keyless automation keeps the community service it used before GT was
      // the default.
      log.info(
        `No translation provider configured. Using the community service. General Translation setup for CI and coding agents: ${GT_SETUP_URL}. To use this service without this message, set ${PROVIDER_ENV}=demosjarco.`,
      );
      // An annotation shows on the run's summary page, where the log line isn't seen.
      if (args.env.GITHUB_ACTIONS === "true") {
        process.stdout.write(
          `::notice title=Machine translation::No translation provider configured, so the community service is used. To use General Translation, set GT_API_KEY and GT_PROJECT_ID from your project at ${GT_DASHBOARD_URL}/?utm_source=inlang&utm_medium=cli&utm_content=ci_notice. To use the community service without this notice, set ${PROVIDER_ENV}=demosjarco.\n`,
        );
      }
      return createCommunityProvider(env);
    }
    if (!projectChoseGt && interactive) {
      // consola otherwise resolves a cancelled prompt with `initial`, a sign-in.
      const choice = await log.prompt(
        "Which translation provider should this project use?",
        {
          type: "select",
          options: [
            { value: "gt", label: "General Translation (recommended)" },
            { value: "community", label: "Community translation service" },
            { value: "other", label: "Other" },
          ],
          initial: "gt",
          cancel: "undefined",
        },
      );
      if (choice === "other") {
        // Nothing is saved: the provider set up from the docs is used without asking.
        throw new MachineTranslateError(
          `To use another translation provider, see ${BYOK_URL}, then run this command again.`,
        );
      }
      if (choice === "community") {
        const provider = createCommunityProvider(env);
        const addedIgnoreRule = await appendToEnvLocal({
          dir,
          text: `${PROVIDER_ENV}=demosjarco\n`,
        }).catch((error: Error) => {
          throw new MachineTranslateError(
            `Couldn't save your choice to .env.local: ${error.message}`,
          );
        });
        log.info(
          [
            `Saved your choice to .env.local. To be asked again, remove ${PROVIDER_ENV} from it.`,
            ...(addedIgnoreRule ? ["Added .env.local to .gitignore."] : []),
          ].join("\n"),
        );
        return provider;
      }
      if (choice !== "gt") throw noProviderError();
    } else if (interactive) {
      log.info("This project uses General Translation. Sign in to translate.");
    }
    // Outside a terminal, a `gt` sign-in on this machine still makes a key,
    // without asking, and `--no-browser` signs in with a code. The sign-in
    // saves the key and its project ID to .env.local.
    const signedIn = await (args.signIn ?? signInToGt)({
      dir,
      settings: args.settings,
      env,
      interactive,
      login: interactive || Boolean(args.noBrowserRequested),
      noBrowser: args.noBrowser,
    }).catch((error: Error) => {
      // The auth package blames the server for a request a sandbox blocked.
      const hint =
        isNetworkFailure(error) &&
        blockedNetworkHint(args.env, signInNetwork(args.env));
      if (!hint) return userError(error);
      throw new MachineTranslateError(
        args.env.CODEX_SANDBOX_NETWORK_DISABLED?.trim()
          ? `Couldn't reach General Translation to sign in. ${hint}`
          : `${error.message.replace(/^gt Error: /, "")} ${hint}`,
      );
    });
    if (!signedIn) {
      throw interactive
        ? noProviderError()
        : await missingGtKeyError(dir, {
            // The flag beats a provider setting in .env files and keys, so
            // only removing it lets another provider be chosen.
            fromFlag: providerFromFlag === "gt" && !providerFromShell,
          });
    }
    credentials = signedIn;
  }
  if (await shareGtProjectId(dir, credentials)) {
    log.info(
      "Saved the General Translation project ID to gt.config.json. Commit it so teammates use the same project.",
    );
  }
  return createGtTranslateProvider({
    apiKey: credentials.apiKey,
    projectId: credentials.projectId,
    userAgent: `inlang-cli/${version}`,
    unreachableHint: blockedNetworkHint(args.env, TRANSLATE_NETWORK),
  });
}

/**
 * Rethrows `error` as a MachineTranslateError: its message is for the user,
 * so it prints without a stack trace.
 */
function userError(error: Error): never {
  throw new MachineTranslateError(error.message);
}

/**
 * Rethrows an invalid gt.config.json or a project ID mismatch as a
 * MachineTranslateError. A file system error, such as an unreadable
 * gt.config.json, keeps its code.
 */
function configError(error: Error & { code?: unknown }): never {
  if (error.code !== undefined) throw error;
  throw new MachineTranslateError(error.message);
}

function noProviderError(): MachineTranslateError {
  return new MachineTranslateError(
    `No translation provider. Run again to sign in to General Translation, or bring your own key: ${BYOK_URL}`,
  );
}

/** CI and agents that chose GT, without a `gt` sign-in, are told how to get a key. */
async function missingGtKeyError(
  dir: string,
  { fromFlag = false }: { fromFlag?: boolean } = {},
): Promise<MachineTranslateError> {
  // Sign-in saves the key to .env.local, so it is held back where sign-in
  // would refuse to save it.
  const problem = await envLocalProblem(dir);
  return new MachineTranslateError(
    [
      "Machine translation needs a General Translation API key.",
      "- In a terminal: run this command directly to sign in. It can't ask through a task runner that captures its output or with CI set. Over SSH, open the printed sign-in URL in your browser.",
      `- CI: set GT_API_KEY and GT_PROJECT_ID from your project at ${GT_DASHBOARD_URL}.`,
      problem
        ? `- Agents: a development key can't be saved: ${problem}, then run this command again.`
        : "- Agents: run this command with --no-browser in the background, and give the user the sign-in URL and code as soon as it prints them. It waits until they sign in, then saves a development key to .env.local and translates. If you can't, tell the user in your final message to run this command in their terminal to sign in.",
      ...(fromFlag
        ? [
            `- To use another provider, remove \`--provider gt\` from the command (for example the machine-translate script in package.json), then set ${PROVIDER_ENV}=demosjarco or bring your own key: ${BYOK_URL}`,
          ]
        : [
            `- Or use the community-operated service: set ${PROVIDER_ENV}=demosjarco.`,
            `- Or bring your own key: ${BYOK_URL}`,
          ]),
    ].join("\n"),
  );
}

/** Agents in a project that chose no provider are told to ask the user. */
async function agentChoiceError(dir: string): Promise<MachineTranslateError> {
  const problem = await envLocalProblem(dir);
  return new MachineTranslateError(
    [
      "No translation provider configured, so nothing was translated. Ask the user which to use:",
      `1. General Translation (recommended): ${problem ? `a development key can't be saved: ${problem}, then run` : "run"} this command again with \`--provider gt --no-browser\` in the background, and give the user the sign-in URL and code as soon as it prints them. It waits until they sign in, then saves a development key to .env.local and translates.`,
      // A variable set for one command would fail the next run.
      `2. Community service (no account needed): add ${PROVIDER_ENV}=demosjarco to .env.local next to project.inlang, so later runs use it too.`,
      `3. Your own DeepL, Google or OpenAI key: ${BYOK_URL}`,
    ].join("\n"),
  );
}

function createCommunityProvider(env: Env): MachineTranslateProvider {
  // Names the service once per run, without arguing against a choice the
  // user made; a run that fell back to it says why separately.
  log.info(
    "Translating with the community-operated service at translate.demosjarco.dev, which inlang doesn't operate.",
  );
  // Scoped to the free service only: opt in to Zero Data Retention upstream.
  const zdr = env[DEMOSJARCO_ZDR_ENV]?.trim().toLowerCase() === "true";
  return createDemosjarcoTranslateProvider(env[DEMOSJARCO_MODEL_ENV], zdr);
}

function resolveNamedProvider(
  providerName: Exclude<MachineTranslateProviderName, "gt">,
  env: Env,
): MachineTranslateProvider {
  if (providerName === "demosjarco") return createCommunityProvider(env);

  if (providerName === "deepl") {
    const apiKey = env[DEEPL_API_KEY_ENV];
    if (!apiKey) {
      throw new MachineTranslateError(
        [
          `${DEEPL_API_KEY_ENV} must be set to use machine translate with DeepL.`,
          "Create your own DeepL API key and export it before running this command.",
          `See ${DEEPL_DOCS_URL}`,
          `See ${BYOK_URL}`,
        ].join("\n"),
      );
    }
    return createDeepLTranslateProvider(apiKey);
  }

  if (providerName === "openai") {
    const apiKey = env[OPENAI_API_KEY_ENV];
    if (!apiKey) {
      throw new MachineTranslateError(
        [
          `${OPENAI_API_KEY_ENV} must be set to use machine translate with OpenAI.`,
          "Create an OpenAI API key and export it before running this command.",
          `See ${BYOK_URL}`,
        ].join("\n"),
      );
    }
    return createOpenAITranslateProvider(
      apiKey,
      env[OPENAI_MODEL_ENV]?.trim() || undefined,
      env[OPENAI_REASONING_EFFORT_ENV]?.trim() || undefined,
    );
  }

  const apiKey = env[GOOGLE_API_KEY_ENV];
  if (!apiKey) {
    throw new MachineTranslateError(
      [
        `${GOOGLE_API_KEY_ENV} must be set to use machine translate.`,
        "Create your own Google Cloud Translation API key and export it before running this command.",
        `See ${BYOK_URL}`,
      ].join("\n"),
    );
  }
  return createGoogleTranslateProvider(apiKey);
}
