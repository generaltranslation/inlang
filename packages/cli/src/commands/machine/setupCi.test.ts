import { afterEach, describe, expect, test, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import nodePath from "node:path";
import type { ProjectSettings } from "@inlang/sdk";
import { log } from "../../utilities/log.js";
import { githubRepo, setupCi, type Run } from "./setupCi.js";

const KEY = "gtx-api-secret-123";
const settings = {
  baseLocale: "en",
  locales: ["en", "de"],
  "plugin.inlang.messageFormat": { pathPattern: "./messages/{locale}.json" },
} as unknown as ProjectSettings;

const directories: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const directory of directories.splice(0))
    fs.rmSync(directory, { recursive: true, force: true });
});

/** A repository root with the project in `app/`, and what it printed. */
function setup(options: { gh?: boolean; workflow?: string } = {}) {
  const root = fs.mkdtempSync(nodePath.join(os.tmpdir(), "inlang-ci-test-"));
  directories.push(root);
  if (options.workflow !== undefined) {
    fs.mkdirSync(nodePath.join(root, ".github/workflows"), { recursive: true });
    fs.writeFileSync(
      nodePath.join(root, ".github/workflows/translate.yml"),
      options.workflow,
    );
  }
  const calls: Array<{ command: string; args: string[]; input?: string }> = [];
  const run: Run = async (command, args, { input }) => {
    calls.push({ command, args, input });
    const ok = (stdout = "") => ({ ok: true, stdout, stderr: "" });
    if (command === "git") {
      if (args[0] === "rev-parse") return ok(`${root}\n`);
      if (args[0] === "remote") return ok("git@github.com:acme/web.git\n");
      return ok("origin/trunk\n");
    }
    return options.gh === false
      ? { ok: false, stdout: "", stderr: "gh isn't installed" }
      : ok();
  };
  const createKey = vi.fn(async () => ({ apiKey: KEY, projectId: "prj_1" }));
  const lines: string[] = [];
  for (const type of Object.keys(log.options.types)) {
    vi.spyOn(log, type as "log").mockImplementation((...args: unknown[]) => {
      lines.push(args.join(" "));
    });
  }
  return {
    root,
    calls,
    createKey,
    output: () => lines.join("\n"),
    setup: (interactive: boolean, confirm = async () => true) =>
      setupCi({
        projectPath: nodePath.join(root, "app/project.inlang"),
        settings,
        env: {},
        interactive,
        noBrowser: false,
        noBrowserRequested: false,
        createKey,
        run,
        confirm,
      }),
  };
}

describe("setupCi", () => {
  test("sets the secrets over stdin with gh and adds a workflow that runs on pushes, never pull requests", async () => {
    const ci = setup();
    await ci.setup(true);

    expect(ci.createKey).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "inlang machine translate CI (acme/web)",
      }),
    );
    expect(ci.calls.filter((call) => call.command === "gh")).toEqual([
      {
        command: "gh",
        args: ["secret", "set", "GT_API_KEY", "--repo", "acme/web"],
        input: KEY,
      },
      {
        command: "gh",
        args: ["secret", "set", "GT_PROJECT_ID", "--repo", "acme/web"],
        input: "prj_1",
      },
    ]);
    expect(ci.calls.flatMap((call) => call.args)).not.toContain(KEY);
    expect(ci.output()).not.toContain(KEY);
    expect(ci.output()).toContain(
      "https://dash.generaltranslation.com/project/prj_1/api-keys",
    );

    const workflow = fs.readFileSync(
      nodePath.join(ci.root, ".github/workflows/translate.yml"),
      "utf8",
    );
    expect(workflow).toContain(
      'push:\n    branches: ["trunk"]\n    paths:\n      - "app/messages/en.json"\n',
    );
    expect(workflow).not.toMatch(/pull_request/);
    expect(workflow).toContain(
      'npx @inlang/cli machine translate --project "app/project.inlang" --provider gt',
    );
    expect(workflow).toContain(
      'npx @inlang/cli check --project "app/project.inlang"',
    );
    for (const uses of workflow.match(/uses: \S+/g)!) {
      expect(uses).toMatch(/@[0-9a-f]{40}$/);
    }
  });

  test("without gh, prints both values once with the repository's secrets page", async () => {
    const ci = setup({ gh: false });
    await ci.setup(true, async () => false);

    expect(ci.output()).toContain(
      "https://github.com/acme/web/settings/secrets/actions",
    );
    expect(ci.output().split(KEY)).toHaveLength(2);
    expect(ci.output()).toContain("GT_PROJECT_ID=prj_1");
    expect(fs.existsSync(nodePath.join(ci.root, ".github"))).toBe(false);
  });

  test("never overwrites a workflow, and outside a terminal prints it instead of writing it", async () => {
    const kept = setup({ workflow: "name: Mine\n" });
    await kept.setup(true);
    expect(
      fs.readFileSync(
        nodePath.join(kept.root, ".github/workflows/translate.yml"),
        "utf8",
      ),
    ).toBe("name: Mine\n");

    const printed = setup();
    const confirm = vi.fn(async () => true);
    await printed.setup(false, confirm);
    expect(confirm).not.toHaveBeenCalled();
    expect(fs.existsSync(nodePath.join(printed.root, ".github"))).toBe(false);
    expect(printed.output()).toContain("name: Translate");
  });

  test("outside a terminal without a sign-in, says how to sign in", async () => {
    const ci = setup();
    ci.createKey.mockResolvedValue(undefined as never);
    await expect(ci.setup(false)).rejects.toThrow("add --no-browser");
    expect(ci.calls.some((call) => call.command === "gh")).toBe(false);
  });
});

test("githubRepo reads HTTPS and SSH remotes", () => {
  expect(githubRepo("https://github.com/acme/web.git")).toBe("acme/web");
  expect(githubRepo("git@github.com:acme/web")).toBe("acme/web");
  expect(githubRepo("ssh://git@github.com/acme/web.git")).toBe("acme/web");
  expect(githubRepo("https://gitlab.com/acme/web.git")).toBeUndefined();
});
