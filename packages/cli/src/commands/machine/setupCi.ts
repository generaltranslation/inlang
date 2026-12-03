import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import nodePath from "node:path";
import type { ProjectSettings } from "@inlang/sdk";
import { log } from "../../utilities/log.js";
import { GT_DASHBOARD_URL } from "./providers/gt.js";
import { createGtCiKey } from "./providers/gtSignIn.js";
import { MachineTranslateError } from "./providers/resolveProvider.js";

const WORKFLOW_PATH = ".github/workflows/translate.yml";
const PR_BRANCH = "inlang/translations";

/** Runs a command, writing `input` to its stdin; never throws. */
export type Run = (
  command: string,
  args: string[],
  options: { cwd: string; input?: string },
) => Promise<{ ok: boolean; stdout: string; stderr: string }>;

/**
 * `inlang machine translate --setup-ci`: creates a General Translation key
 * for CI, separate from the development key in .env.local, sets it and the
 * project ID as GitHub Actions secrets with `gh` (else prints them once), and
 * offers a workflow that translates on pushes that change the base locale's
 * messages. The key is never written to disk, passed as an argument or
 * logged, except in that one printout.
 */
export async function setupCi(args: {
  projectPath: string;
  settings: ProjectSettings;
  env: Record<string, string | undefined>;
  /** Whether the user can be asked: to sign in, pick a project, or write the workflow. */
  interactive: boolean;
  /** Sign in with a code instead of a browser on this machine. */
  noBrowser: boolean;
  /** `--no-browser` was passed: sign in with a code outside a terminal too. */
  noBrowserRequested: boolean;
  createKey?: typeof createGtCiKey;
  run?: Run;
  confirm?: (message: string) => Promise<boolean>;
}): Promise<void> {
  const {
    interactive,
    run = runCommand,
    confirm = async (message) =>
      (await log.prompt(message, {
        type: "confirm",
        initial: true,
        cancel: "undefined",
      })) === true,
  } = args;
  const dir = nodePath.dirname(nodePath.resolve(args.projectPath));
  const git = async (...gitArgs: string[]) => {
    const result = await run("git", gitArgs, { cwd: dir });
    return result.ok ? result.stdout.trim() : undefined;
  };
  const root = (await git("rev-parse", "--show-toplevel")) ?? dir;
  const repo = githubRepo((await git("remote", "get-url", "origin")) ?? "");
  const branch =
    (await git("symbolic-ref", "--short", "refs/remotes/origin/HEAD"))?.replace(
      /^origin\//,
      "",
    ) ?? "main";

  const credentials = await (args.createKey ?? createGtCiKey)({
    dir,
    settings: args.settings,
    env: args.env,
    interactive,
    login: interactive || args.noBrowserRequested,
    noBrowser: args.noBrowser,
    name: `inlang machine translate CI${repo ? ` (${repo})` : ""}`,
  }).catch((error: Error) => {
    throw new MachineTranslateError(error.message);
  });
  if (!credentials) {
    throw new MachineTranslateError(
      interactive
        ? "Cancelled. Nothing was set up."
        : "Setting up CI needs a General Translation sign-in. Run this command in a terminal, or add --no-browser to sign in with a code: it prints a URL and a code to open and enter in a browser.",
    );
  }
  const keysUrl = `${GT_DASHBOARD_URL}/project/${credentials.projectId}/api-keys`;
  const done = [
    `Created a General Translation API key for CI that may only translate. Each run of --setup-ci creates another; revoke old ones at ${keysUrl}.`,
  ];

  const secrets = {
    GT_API_KEY: credentials.apiKey,
    GT_PROJECT_ID: credentials.projectId,
  };
  const unset: string[] = [];
  let ghError = repo ? "" : "no GitHub remote named origin";
  for (const [name, value] of Object.entries(secrets)) {
    // The value goes over stdin, never on a command line.
    const result =
      repo && !ghError
        ? await run("gh", ["secret", "set", name, "--repo", repo], {
            cwd: dir,
            input: value,
          })
        : undefined;
    if (result?.ok) continue;
    ghError ||= result?.stderr.trim().split("\n")[0] || "gh failed";
    unset.push(name);
  }
  if (unset.length < Object.keys(secrets).length) {
    done.push(
      `Set the ${Object.keys(secrets)
        .filter((name) => !unset.includes(name))
        .join(" and ")} secrets in ${repo}.`,
    );
  }
  if (unset.length > 0) {
    // The one time the key is shown: it is in no file and can't be read back.
    log.log(
      [
        `Couldn't set the secrets with the GitHub CLI (${ghError}). Add them as repository secrets${
          repo
            ? ` at https://github.com/${repo}/settings/secrets/actions`
            : " in your CI"
        }; the key isn't shown again:`,
        ...unset.map(
          (name) => `  ${name}=${secrets[name as keyof typeof secrets]}`,
        ),
      ].join("\n"),
    );
  }

  const workflowFile = nodePath.join(root, WORKFLOW_PATH);
  const workflow = ciWorkflow({
    branch,
    project: toPosix(
      nodePath.relative(root, nodePath.resolve(args.projectPath)),
    ),
    paths: baseLocaleFiles(args.settings).map((pattern) =>
      toPosix(nodePath.relative(root, nodePath.resolve(dir, pattern))),
    ),
  });
  const exists = await fs.stat(workflowFile).then(
    () => true,
    () => false,
  );
  if (exists) {
    done.push(`Left the existing ${WORKFLOW_PATH} as it is.`);
  } else if (
    interactive &&
    (await confirm(
      `Add ${WORKFLOW_PATH}? On pushes to ${branch} that change the ${args.settings.baseLocale} messages, it translates and opens a pull request with the translations.`,
    ))
  ) {
    await fs.mkdir(nodePath.dirname(workflowFile), { recursive: true });
    await fs.writeFile(workflowFile, workflow);
    done.push(
      `Added ${WORKFLOW_PATH}; commit it. In the repository's Settings > Actions > General, allow GitHub Actions to create pull requests.`,
    );
  } else if (!interactive) {
    log.log(
      `To translate in GitHub Actions, add this as ${WORKFLOW_PATH} and allow GitHub Actions to create pull requests in the repository's Settings > Actions > General:\n\n${workflow}`,
    );
  }
  log.success(done.join("\n"));
}

/** `owner/repo` of a GitHub remote URL (HTTPS or SSH). */
export function githubRepo(url: string): string | undefined {
  return /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/.exec(
    url.trim(),
  )?.[1];
}

/**
 * The base locale's message files, from the plugins' `pathPattern` settings,
 * relative to the folder of project.inlang. Patterns without a locale, as for
 * a single file of all locales, are left out.
 */
function baseLocaleFiles(settings: ProjectSettings): string[] {
  const patterns = Object.values(settings).flatMap((value) => {
    const pattern = (value as { pathPattern?: unknown } | undefined)
      ?.pathPattern;
    if (typeof pattern === "string") return [pattern];
    if (pattern && typeof pattern === "object") return Object.values(pattern);
    return [];
  });
  return patterns
    .filter(
      (pattern): pattern is string =>
        typeof pattern === "string" && /\{(locale|languageTag)\}/.test(pattern),
    )
    .map((pattern) =>
      pattern.replaceAll(/\{(locale|languageTag)\}/g, settings.baseLocale),
    );
}

/**
 * A GitHub Actions workflow that translates on pushes to `branch` that change
 * `paths` (every push without them), and opens or updates a pull request with
 * the translations. It never runs for pull requests, where the key would be
 * exposed to code from forks.
 */
function ciWorkflow(args: {
  branch: string;
  project: string;
  paths: string[];
}): string {
  const q = JSON.stringify;
  const project = q(args.project);
  return `name: Translate

on:
  push:
    branches: [${q(args.branch)}]
${
  args.paths.length > 0
    ? `    paths:\n${args.paths.map((path) => `      - ${q(path)}\n`).join("")}`
    : ""
}
permissions:
  contents: write
  pull-requests: write

concurrency: translate

jobs:
  translate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0
      - uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4.4.0
        with:
          node-version: 22
      # Translates new messages and those whose source changed.
      - run: npx @inlang/cli machine translate --project ${project} --provider gt
        env:
          GT_API_KEY: \${{ secrets.GT_API_KEY }}
          GT_PROJECT_ID: \${{ secrets.GT_PROJECT_ID }}
      - run: npx @inlang/cli check --project ${project}
      - name: Open or update the translations pull request
        env:
          GH_TOKEN: \${{ github.token }}
        run: |
          git add -A
          git diff --cached --quiet && exit 0
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git commit -m "Update translations"
          git push --force origin HEAD:refs/heads/${PR_BRANCH}
          if [ -z "$(gh pr list --head ${PR_BRANCH} --state open --json number --jq '.[].number')" ]; then
            gh pr create --head ${PR_BRANCH} --base ${q(args.branch)} --title "Update translations" --body "Machine translated with inlang."
          fi
`;
}

function toPosix(path: string): string {
  return path.split(nodePath.sep).join("/");
}

const runCommand: Run = (command, args, { cwd, input }) =>
  new Promise((resolve) => {
    const child = execFile(command, args, { cwd }, (error, stdout, stderr) =>
      resolve({
        ok: !error,
        stdout,
        stderr:
          (error as NodeJS.ErrnoException | null)?.code === "ENOENT"
            ? `${command} isn't installed`
            : stderr,
      }),
    );
    child.stdin?.end(input);
  });
