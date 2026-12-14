import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import nodePath from "node:path";
import {
  ApiError,
  createApiClient,
  createProject,
  createProjectApiKey,
  listOrgs,
  listProjects,
  paginate,
  ProjectApiKeyPermission,
  type UserTokenProvider,
} from "@generaltranslation/api";
import {
  createUserTokenProvider,
  hasLogin,
  login,
  UserAuthError,
} from "@generaltranslation/auth";
import type { ProjectSettings } from "@inlang/sdk";
import { parse as parseEnvFile } from "dotenv";
import { log } from "../../../utilities/log.js";
// The API the translate provider calls. Passed to the sign-in, which
// otherwise follows the GT_API_URL variable, so a gt developer's API setting
// can't make this CLI sign in for another API than the one it translates
// with. GT_AUTH_URL still chooses the sign-in server, as in gt.
import { GT_API_URL, GT_DASHBOARD_URL } from "./gt.js";

const KEY_NAME = "Development key (inlang machine translate)";
// Lets General Translation count sign-ups that started in this CLI.
const SIGN_IN_UTM = { source: "inlang", medium: "cli" };
// The choice to create a project; project IDs are never empty.
const NEW_PROJECT = "";

type GtCredentials = { apiKey: string; projectId?: string };

type Prompt = (
  message: string,
  options: NonNullable<Parameters<typeof log.prompt>[1]>,
) => Promise<unknown>;

/**
 * General Translation credentials from `env`, else from `dir`'s `.env` and
 * `.env.local`, the files gt itself loads (`.env.local` overrides `.env`).
 * Key and project ID come from the same source, so a key from `env` is never
 * paired with a project ID from a file.
 *
 * `gt init` names the variables after the framework: `GT_API_KEY` for
 * Next.js, `<prefix>GT_DEV_API_KEY` (e.g. `VITE_`) otherwise, and the project
 * ID `<prefix>GT_PROJECT_ID` with the key's prefix.
 */
export async function readGtCredentials(args: {
  env: Record<string, string | undefined>;
  dir: string;
}): Promise<(GtCredentials & { source: CredentialSource }) | undefined> {
  const fromEnv = findCredentials(args.env);
  if (fromEnv) return { ...fromEnv, source: "the environment" };
  const fromFiles = findCredentials(await readEnvFiles(args.dir));
  return fromFiles && { ...fromFiles, source: ".env.local or .env" };
}

/** Where a key was found, as error messages name it. */
export type CredentialSource = "the environment" | ".env.local or .env";

/** The key's prefix is group 1. */
const API_KEY = /^(?:GT_API_KEY|((?:\w*_)?)GT_DEV_API_KEY)$/;
const PROJECT_ID = /(^|_)GT_PROJECT_ID$/;

function findVariable(
  variables: Record<string, string | undefined>,
  name: RegExp,
): string | undefined {
  return Object.entries(variables).find(
    ([key, value]) => name.test(key) && value,
  )?.[1];
}

function findCredentials(
  variables: Record<string, string | undefined>,
): GtCredentials | undefined {
  for (const [name, apiKey] of Object.entries(variables)) {
    const match = API_KEY.exec(name);
    if (!match || !apiKey) continue;
    // A project ID of another prefix belongs to another key, such as the
    // server's `GT_PROJECT_ID` next to a client's `VITE_GT_DEV_API_KEY`.
    return {
      apiKey,
      projectId: variables[`${match[1] ?? ""}GT_PROJECT_ID`] || undefined,
    };
  }
  return undefined;
}

export async function readEnvFiles(
  dir: string,
): Promise<Record<string, string>> {
  return {
    ...(await readEnvFile(dir, ".env")),
    ...(await readEnvFile(dir, ".env.local")),
  };
}

async function readEnvFile(
  dir: string,
  file: string,
): Promise<Record<string, string>> {
  const content = await fs
    .readFile(nodePath.join(dir, file), "utf8")
    .catch((error) => {
      if (error.code === "ENOENT") return "";
      throw error;
    });
  return parseEnvFile(content);
}

/** The sign-in and the user's API client; tests replace them. */
export type GtAccount = {
  hasLogin: () => Promise<boolean>;
  login: (options: Parameters<typeof login>[0]) => Promise<void>;
  userTokenProvider: UserTokenProvider;
  fetch?: typeof fetch;
};

// consola's methods read `this`.
const warn = (message: string) => log.warn(message);

const defaultAccount: GtAccount = {
  hasLogin: () => hasLogin({ baseUrl: GT_API_URL, onWarning: warn }),
  login,
  // Reads the sign-in only when a request needs it.
  userTokenProvider: createUserTokenProvider({
    baseUrl: GT_API_URL,
    onWarning: warn,
  }),
};

/**
 * Signs the user in to General Translation, unless a `gt` sign-in on this
 * machine is still valid, and makes a key for the project `dir`'s .env files,
 * gt.config.json or `env` name, else for the account's only project, else for
 * one the user chooses or creates in their organization. The key may only
 * translate. It and its project ID are appended
 * to `dir/.env.local`, and the key is never printed. Resolves `undefined` if
 * the user cancels the question for the organization.
 *
 * Without `interactive`, it doesn't ask: it fails if it would have to. It
 * then signs in only with `login`, and otherwise resolves `undefined`
 * without a valid sign-in.
 *
 * `.env.local` gets a `.gitignore` rule unless git ignores it already, and a
 * tracked or symlinked `.env.local` fails before the sign-in.
 */
export function signInToGt(
  args: Parameters<typeof signInAndSaveKey>[0],
): Promise<GtCredentials | undefined> {
  return signInAndSaveKey(args).catch((error: unknown) => {
    // The auth package's errors say to run `gt login`, which inlang users may
    // not have installed.
    if (error instanceof Error && error.message.includes("`gt login`")) {
      throw new Error(
        error.message
          .replaceAll("gt Error: ", "")
          .replace(
            /Run `gt login`(?: again| to sign in)?\./,
            "Run this command again to sign in.",
          ),
        { cause: error },
      );
    }
    throw error;
  });
}

async function signInAndSaveKey(args: {
  dir: string;
  settings: ProjectSettings;
  env: Record<string, string | undefined>;
  interactive?: boolean;
  /** Whether to sign in without a valid sign-in; by default, if `interactive`. */
  login?: boolean;
  /** Sign in with a code instead of in this machine's browser. */
  noBrowser?: boolean;
  prompt?: Prompt;
  account?: GtAccount;
}): Promise<GtCredentials | undefined> {
  const {
    dir,
    settings,
    env,
    interactive = true,
    login = interactive,
    noBrowser,
    // consola's prompt reads `this`.
    prompt = (message, options) => log.prompt(message, options),
    account = defaultAccount,
  } = args;
  const signedIn = await isSignedIn(account);
  // Before the checks: CI without a key must hear how to set one, not why
  // a key can't be saved here.
  if (!login && !signedIn) return undefined;
  const problem = await envLocalProblem(dir);
  if (problem) {
    throw new Error(
      `Can't save the General Translation key: ${problem}, then run again.`,
    );
  }
  let projectId = await findGtProjectId(dir, env);
  // A project ID from the project or the environment, as opposed to one this
  // run chose: only that one can be removed to choose another.
  const configuredProject = Boolean(projectId);

  if (!signedIn) {
    await account.login({
      baseUrl: GT_API_URL,
      noBrowser,
      utm: SIGN_IN_UTM,
      onWarning: warn,
      onAuthorizationUrl: (url) =>
        log.log(
          `Opening your browser to sign in to General Translation. If it doesn't open, visit:\n${url}`,
        ),
      // With noBrowser, and over SSH.
      onDeviceCode: ({ userCode, verificationUri, verificationUriComplete }) =>
        log.log(
          verificationUriComplete
            ? `Sign in to General Translation in your browser: ${verificationUriComplete}`
            : `Sign in to General Translation in your browser: ${verificationUri}\nThen enter the code ${userCode}.`,
        ),
    });
  }
  const client = createApiClient({
    baseUrl: GT_API_URL,
    userTokenProvider: account.userTokenProvider,
    ...(account.fetch ? { fetch: account.fetch } : {}),
  });

  let createdProject = false;
  let addedIgnoreRule = false;
  // Each request can take minutes on a bad connection (the client retries a
  // read up to 3 times after 60-second timeouts), so say what is waiting.
  // There is no overall deadline: one that ended the run while a project was
  // being created could leave a project whose ID was never saved, and the
  // next run would create another.
  if (!projectId) {
    // As gt init does: one of the user's projects, or a new one.
    log.start("Loading your General Translation projects...");
    const projects = [];
    for await (const project of paginate(listProjects, { client })) {
      projects.push(project);
    }
    // Onboarding gives every new organization a project, and the free plan
    // allows only one, so after signing in, as a new account does, the only
    // project is the one to use: a new project would fail on the free plan.
    // A sign-in saved earlier, as for another repository, doesn't choose for
    // this one: its only project may be a client's.
    const only = !signedIn && projects.length === 1 ? projects[0] : undefined;
    if (only) {
      log.info(
        `Using your General Translation project ${only.name} (organization ${only.orgName}).`,
      );
    } else if (projects.length > 0 && !interactive) {
      // An agent can't answer the menu, but can ask the user and set the ID.
      throw new Error(
        [
          "Your General Translation account has projects. Ask the user which one this inlang project should use:",
          ...projects.map(
            (project) =>
              `- ${project.name} (organization ${project.orgName}): ${project.id}`,
          ),
          `Then run this command again with GT_PROJECT_ID=<its ID> set in the shell. The sign-in is saved, so it doesn't sign in again. For a new project, create one at ${GT_DASHBOARD_URL} and use its ID. In a terminal, this command asks instead.`,
        ].join("\n"),
      );
    }
    const choice = only
      ? only.id
      : projects.length === 0
        ? NEW_PROJECT
        : await prompt(
            "Which General Translation project should this inlang project use?",
            {
              type: "select",
              options: [
                ...projects.map((project) => ({
                  label: project.name,
                  value: project.id,
                  hint: project.orgName,
                })),
                { label: "Create a new project", value: NEW_PROJECT },
              ],
              cancel: "undefined",
            },
          );
    if (typeof choice !== "string") return undefined;
    if (choice !== NEW_PROJECT) projectId = choice;
  }
  if (!projectId) {
    log.start("Loading your General Translation organizations...");
    const orgs = [];
    for await (const org of paginate(listOrgs, { client })) orgs.push(org);
    if (orgs.length === 0) {
      throw new Error(
        `Your General Translation account has no organization. Create one at ${GT_DASHBOARD_URL}, then run again.`,
      );
    }
    if (orgs.length > 1 && !interactive) {
      throw new Error(
        [
          `Your General Translation account has several organizations. Ask the user to create a project in one of them at ${GT_DASHBOARD_URL} and give you its ID:`,
          ...orgs.map((org) => `- ${org.name}`),
          "Then run this command again with GT_PROJECT_ID=<its ID> set in the shell. The sign-in is saved, so it doesn't sign in again. In a terminal, this command asks instead.",
        ].join("\n"),
      );
    }
    const orgId =
      orgs.length === 1
        ? orgs[0]!.id
        : await prompt(
            "Which General Translation organization should the project belong to?",
            {
              type: "select",
              options: orgs.map((org) => ({ label: org.name, value: org.id })),
              cancel: "undefined",
            },
          );
    if (typeof orgId !== "string") return undefined;
    log.start("Creating the General Translation project...");
    const { data } = await createProject({
      client,
      path: { orgId },
      body: {
        name: nodePath.basename(nodePath.resolve(dir)),
        defaultLocale: settings.baseLocale,
      },
      throwOnError: true,
    }).catch((error: Error) => {
      throw new Error(
        `Couldn't create the General Translation project: ${error.message}`,
        { cause: error },
      );
    });
    projectId = data.id;
    createdProject = true;
    // Saved before the key is made: if that fails, the next run makes a key
    // for this project instead of creating another.
    addedIgnoreRule = await appendToEnvLocal({
      dir,
      text: `GT_PROJECT_ID=${projectId}\n`,
    });
  }
  log.start("Creating a General Translation API key...");
  const { data: key } = await createProjectApiKey({
    client,
    path: { projectId },
    body: {
      name: KEY_NAME,
      permissions: [ProjectApiKeyPermission["PROJECT:TRANSLATIONS:GENERATE"]],
    },
    throwOnError: true,
  }).catch(async (error: Error) => {
    // A teammate's sign-in for the project gt.config.json shares fails here
    // if they aren't in its organization, on every run until they act.
    const noAccess =
      !createdProject &&
      error instanceof ApiError &&
      (error.status === 403 || error.status === 404);
    const configuredIn =
      noAccess && configuredProject
        ? await projectIdSources(dir, env, projectId!)
        : undefined;
    throw new Error(
      `Couldn't create a General Translation API key for project ${projectId}: ${
        noAccess
          ? `${error.message.replace(/\.?$/, ".")} ${
              error.status === 403
                ? "If you are a member of its organization, ask a project admin for project:api_keys:write. If you aren't, ask to be invited"
                : "If you aren't a member of its organization, ask to be invited"
            }, or ${
              configuredIn
                ? removeProjectIdSteps(configuredIn)
                : `run this command again to choose another project, or create one at ${GT_DASHBOARD_URL} and run it with GT_PROJECT_ID=<its ID>`
            }.`
          : error.message
      }`,
      { cause: error },
    );
  });

  // The key's project ID is kept next to it in .env.local, which names this
  // project already after a failed key. One in .env alone doesn't count: the
  // project ID is shared from .env.local, and .env may change.
  const savedProjectId =
    parseEnvFile(
      await fs
        .readFile(nodePath.join(dir, ".env.local"), "utf8")
        .catch(() => ""),
    ).GT_PROJECT_ID === projectId;
  const addedIgnoreRuleWithKey = await appendToEnvLocal({
    dir,
    text: `${savedProjectId ? "" : `GT_PROJECT_ID=${projectId}\n`}GT_DEV_API_KEY=${key.key}\n`,
  });
  log.success(
    [
      ...(createdProject ? ["Created the General Translation project."] : []),
      "Saved the API key to .env.local.",
      ...(addedIgnoreRule || addedIgnoreRuleWithKey
        ? ["Added .env.local to .gitignore."]
        : []),
    ].join("\n"),
  );
  return { apiKey: key.key, projectId };
}

/**
 * Whether gt's stored sign-in can still make requests. One whose refresh
 * token expired or was revoked stays stored, and only a new sign-in replaces
 * it. The auth package reports that and a temporary failure to refresh, such
 * as being offline, with the same `oauth` code, so both count as signed out:
 * the second then signs in again, or fails with the sign-in's own error. That
 * is rare and harmless, and telling the two apart belongs in
 * `@generaltranslation/auth`, which this CLI doesn't change.
 */
async function isSignedIn(account: GtAccount): Promise<boolean> {
  if (!(await account.hasLogin())) return false;
  return account.userTokenProvider.getAccessToken().then(
    () => true,
    (error: unknown) => {
      if (error instanceof UserAuthError) return false;
      throw error;
    },
  );
}

/**
 * Where a configured project ID is set: gt.config.json and the .env files
 * that name it, and a variable that only the shell sets, as agents are told
 * to set GT_PROJECT_ID. `env` holds the .env files' variables too.
 */
async function projectIdSources(
  dir: string,
  env: Record<string, string | undefined>,
  projectId: string,
): Promise<{ files: string[]; variable?: string }> {
  const files: string[] = [];
  if ((await readGtConfigProjectId(dir).catch(() => undefined)) === projectId) {
    files.push("gt.config.json");
  }
  const fromFiles = new Set<string>();
  for (const file of [".env.local", ".env"]) {
    const variables = await readEnvFile(dir, file).catch(() => ({}));
    for (const [name, value] of Object.entries(variables)) {
      if (!PROJECT_ID.test(name) || value !== projectId) continue;
      fromFiles.add(name);
      if (!files.includes(file)) files.push(file);
    }
  }
  const variable = Object.entries(env).find(
    ([name, value]) =>
      PROJECT_ID.test(name) && value === projectId && !fromFiles.has(name),
  )?.[0];
  return { files, variable };
}

/** How to stop using a configured project, for the places `projectIdSources` found. */
function removeProjectIdSteps({
  files,
  variable,
}: {
  files: string[];
  variable?: string;
}): string {
  const steps = [
    ...(files.length > 0
      ? [`remove the project ID from ${files.join(" and ")}`]
      : []),
    ...(variable ? [`unset ${variable} in the shell`] : []),
  ];
  if (steps.length === 0) {
    return "remove the project ID from gt.config.json and the .env files to create your own project, then run again";
  }
  // Another ID in the shell than a file's fails as a mismatch.
  return `${steps.join(" and ")} to create your own project${variable && files.length === 0 ? `, or set ${variable} to another project's ID` : ""}, then run again`;
}

/** Codes of a request that never reached the server, as in a sandbox without network access. */
const NETWORK_ERROR_CODES = new Set([
  "ENOTFOUND",
  "EAI_AGAIN",
  "EPERM",
  "EACCES",
  "ECONNREFUSED",
  "ECONNRESET",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "ETIMEDOUT",
  "UND_ERR_CONNECT_TIMEOUT",
]);

/**
 * Whether a sign-in failed because General Translation couldn't be reached:
 * a network error code anywhere in the error's causes, or the auth package's
 * failure without an HTTP status, which doesn't keep the network error.
 */
export function isNetworkFailure(error: unknown): boolean {
  let cause = error;
  // A few levels: wrappers add one each.
  for (let depth = 0; depth < 5 && cause instanceof Error; depth++) {
    const code = (cause as { code?: unknown }).code;
    // A file error, such as an unreadable stored sign-in, names its path.
    const fileError = typeof (cause as { path?: unknown }).path === "string";
    if (typeof code === "string" && NETWORK_ERROR_CODES.has(code) && !fileError)
      return true;
    if (
      cause instanceof UserAuthError &&
      code === "oauth" &&
      cause.message.includes("Check the authorization server") &&
      !/\(HTTP \d+\)/.test(cause.message)
    ) {
      return true;
    }
    cause = cause.cause;
  }
  return false;
}

/**
 * Why a key must not be saved to `dir/.env.local`, as the start of a
 * sentence that says how to fix it: git tracks it; it is a symlink, through
 * which an ignored .env.local could still write the key to a tracked file; or
 * git doesn't ignore it and can't be made to, as git doesn't read a symlinked
 * .gitignore.
 */
export async function envLocalProblem(
  dir: string,
): Promise<string | undefined> {
  const tracked = await gitTracksEnvLocal(dir);
  if (typeof tracked === "string") return tracked;
  if (tracked) {
    return ".env.local is tracked by git. Untrack it with `git rm --cached .env.local`";
  }
  const envLocal = await fs
    .lstat(nodePath.join(dir, ".env.local"))
    .catch(() => undefined);
  if (envLocal?.isSymbolicLink()) {
    return ".env.local is a symbolic link. Replace it with a regular file";
  }
  const gitignore = await fs
    .lstat(nodePath.join(dir, ".gitignore"))
    .catch(() => undefined);
  if (
    gitignore?.isSymbolicLink() &&
    !(await git(dir, "check-ignore", "-q", "--", ".env.local"))
  ) {
    return ".gitignore is a symbolic link, which git doesn't read, so it can't ignore .env.local. Replace it with a regular file";
  }
  // Checked before a project is created: a project whose ID can't be saved
  // would be created again on every run. .gitignore only if a rule for
  // .env.local will be added to it.
  const files = (await envLocalIgnored(dir))
    ? [".env.local"]
    : [".env.local", ".gitignore"];
  for (const file of files) {
    const path = nodePath.join(dir, file);
    const stat = await fs.stat(path).catch(() => undefined);
    if (stat && !stat.isFile()) {
      return `${file} isn't a file. Replace it with a regular file`;
    }
    const writable = await fs.access(stat ? path : dir, fs.constants.W_OK).then(
      () => true,
      () => false,
    );
    if (!writable) {
      return `${stat ? file : dir} can't be written. Make it writable`;
    }
  }
  return undefined;
}

/**
 * Whether `dir/.env.local` needs no `.gitignore` rule: git ignores it, or,
 * where git can't tell, `.env.local` is the last line of `.gitignore`.
 */
async function envLocalIgnored(dir: string): Promise<boolean> {
  return (
    (await git(dir, "check-ignore", "-q", "--", ".env.local")) ||
    (
      await fs
        .readFile(nodePath.join(dir, ".gitignore"), "utf8")
        .catch(() => "")
    )
      .split(/\r?\n/)
      .filter((line) => line.trim())
      // git ignores trailing spaces, and a leading slash anchors the rule
      // to this folder.
      .at(-1)
      ?.trimEnd()
      .replace(/^\//, "") === ".env.local"
  );
}

/**
 * Appends `text` to `dir/.env.local`, which only the user can read if it is
 * new, and resolves whether it added a `.gitignore` rule for the file first.
 * It does unless git ignores the file: outside a work tree too, or a later
 * `git init` would commit it. There git can't tell, so `.env.local` as the
 * last line of `.gitignore` counts too: the rule this run added isn't added
 * again, while an earlier line, which a later one may undo, doesn't count.
 */
export async function appendToEnvLocal(args: {
  dir: string;
  text: string;
}): Promise<boolean> {
  const ignored = await envLocalIgnored(args.dir);
  if (!ignored) {
    await appendToFile({
      file: nodePath.join(args.dir, ".gitignore"),
      text: ".env.local\n",
    });
  }
  await appendToFile({
    file: nodePath.join(args.dir, ".env.local"),
    text: args.text,
    mode: 0o600,
  });
  return !ignored;
}

/**
 * Copies the project ID of the key in `dir/.env.local` to gt.config.json, if
 * that key and project ID are `inUse`, unless gt.config.json names a project
 * or isn't a JSON object, and resolves whether it did. .env.local isn't
 * shared, so a teammate's sign-in would otherwise create another project. A
 * key from elsewhere, such as the shell, may belong to another project.
 */
export async function shareGtProjectId(
  dir: string,
  inUse: GtCredentials,
): Promise<boolean> {
  const envLocal = await fs
    .readFile(nodePath.join(dir, ".env.local"), "utf8")
    .catch(() => "");
  const saved = findCredentials(parseEnvFile(envLocal));
  const projectId = saved?.projectId;
  if (
    !projectId ||
    saved.apiKey !== inUse.apiKey ||
    projectId !== inUse.projectId
  ) {
    return false;
  }
  const path = nodePath.join(dir, "gt.config.json");
  const text = await fs.readFile(path, "utf8").catch(() => undefined);
  const config = text === undefined ? {} : parseJson(text);
  if (
    typeof config !== "object" ||
    config === null ||
    Array.isArray(config) ||
    config.projectId
  ) {
    return false;
  }
  await fs.writeFile(
    path,
    `${JSON.stringify({ ...config, projectId }, null, 2)}\n`,
  );
  return true;
}

/**
 * The General Translation project that `dir`'s .env files, gt.config.json or
 * the environment name. One in .env or .env.local comes first: a new key is
 * saved next to it, and readGtCredentials pairs a key with the project ID from
 * the same source. A missing gt.config.json is allowed; an unreadable or
 * invalid one throws, rather than a second project being created or, without
 * a key, the text being sent to the community service.
 */
export async function findGtProjectId(
  dir: string,
  env: Record<string, string | undefined>,
): Promise<string | undefined> {
  const projectId = await readGtConfigProjectId(dir);
  // .env.local overrides .env, as for the app.
  const fromEnvFiles =
    findVariable(await readEnvFile(dir, ".env.local"), PROJECT_ID) ||
    findVariable(await readEnvFile(dir, ".env"), PROJECT_ID);
  const fromEnv = findVariable(env, PROJECT_ID);
  // As gt does: a key for either project would be wrong for some of the
  // project's users.
  for (const [where, other] of [
    [".env.local or .env", fromEnvFiles],
    ["the environment", fromEnv],
  ] as const) {
    if (projectId && other && other !== projectId) {
      throw new Error(projectIdMismatch(projectId, where, other));
    }
  }
  return fromEnvFiles || projectId || fromEnv;
}

/** The error for a project ID other than gt.config.json's, as gt words it. */
export function projectIdMismatch(
  configured: string,
  where: CredentialSource,
  other: string,
): string {
  return `Project ID mismatch: gt.config.json uses ${configured}, but ${where} uses ${other}. Use the same project ID in both, then run again.`;
}

/**
 * The project ID in `dir/gt.config.json`, if any. A missing file is allowed;
 * an unreadable or invalid one throws.
 */
export async function readGtConfigProjectId(
  dir: string,
): Promise<string | undefined> {
  const configPath = nodePath.join(dir, "gt.config.json");
  const text = await fs.readFile(configPath, "utf8").catch((error) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });
  if (text !== undefined) {
    let config: unknown;
    try {
      config = JSON.parse(text);
    } catch {
      throw new Error(
        `Invalid General Translation config at ${configPath}: expected valid JSON.`,
      );
    }
    if (
      typeof config !== "object" ||
      config === null ||
      Array.isArray(config)
    ) {
      throw new Error(
        `Invalid General Translation config at ${configPath}: expected a JSON object.`,
      );
    }
    if ("projectId" in config) {
      if (typeof config.projectId !== "string" || !config.projectId.trim()) {
        throw new Error(
          `Invalid General Translation config at ${configPath}: projectId must be a non-empty string.`,
        );
      }
      return config.projectId.trim();
    }
  }
  return undefined;
}

/**
 * Whether git tracks `dir/.env.local`: false outside a repository, and why it
 * can't tell otherwise, as the start of a sentence that says how to fix it:
 * git fails, as in a repository it refuses for "dubious ownership", or isn't
 * installed in a folder that is in a repository.
 */
function gitTracksEnvLocal(dir: string): Promise<boolean | string> {
  return new Promise((resolve) =>
    execFile(
      "git",
      ["ls-files", "--error-unmatch", "--", ".env.local"],
      // English messages, for "not a git repository".
      { cwd: dir, env: { ...process.env, LC_ALL: "C" } },
      async (error, _stdout, stderr) => {
        if (!error) return resolve(true);
        if (error.code === 1 || /not a git repository/.test(stderr)) {
          return resolve(false);
        }
        // Without git, a tracked .env.local looks untracked.
        if (error.code === "ENOENT") {
          return resolve(
            (await inGitRepository(dir)) &&
              "git isn't installed, so whether git tracks .env.local in this repository can't be checked. Install git",
          );
        }
        resolve(
          `git can't tell whether it tracks .env.local (${stderr.trim().split("\n")[0] || error.message}). Fix that`,
        );
      },
    ),
  );
}

/** Whether `dir` or a folder above it has a `.git` folder or file. */
async function inGitRepository(dir: string): Promise<boolean> {
  for (let folder = nodePath.resolve(dir); ; ) {
    if (await fs.lstat(nodePath.join(folder, ".git")).catch(() => undefined)) {
      return true;
    }
    const parent = nodePath.dirname(folder);
    if (parent === folder) return false;
    folder = parent;
  }
}

/** Whether git exits with 0; false without git, where the folder is no work tree. */
function git(dir: string, ...args: string[]): Promise<boolean> {
  return new Promise((resolve) =>
    execFile("git", args, { cwd: dir }, (error) => resolve(!error)),
  );
}

/** Appends `text` to `file` on a new line, creating the file if needed. */
async function appendToFile({
  file,
  text,
  mode,
}: {
  file: string;
  text: string;
  /** Only for a new file. */
  mode?: number;
}): Promise<void> {
  const content = await fs.readFile(file, "utf8").catch(() => "");
  const separator = content && !content.endsWith("\n") ? "\n" : "";
  await fs.appendFile(file, separator + text, { mode });
}

function parseJson(text: string): any {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
