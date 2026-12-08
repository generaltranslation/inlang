import fs from "node:fs";
import os from "node:os";
import nodePath from "node:path";
import type { ProjectSettings } from "@inlang/sdk";
import { afterEach, expect, test } from "vitest";
import { sourceCodeByBundle } from "./sourceCode.js";

const PACKAGE = "@generaltranslation/paraglide-js";
const usage = { before: "<main>", target: "{m.home()}", after: "</main>" };
const workspaces: string[] = [];

afterEach(() => {
  for (const root of workspaces.splice(0))
    fs.rmSync(root, { recursive: true, force: true });
});

/**
 * A workspace with the packages `apps/web` and `apps/docs`, in which the
 * folders in `listedBy` list `PACKAGE` in their `package.json`. `PACKAGE` is
 * installed once, hoisted to the root; its compiler writes a usage of `home`
 * into the project it runs for.
 */
function workspace(listedBy: string[]) {
  const root = fs.mkdtempSync(
    nodePath.join(os.tmpdir(), "inlang-source-code-"),
  );
  workspaces.push(root);
  const write = (path: string, content: string) => {
    fs.mkdirSync(nodePath.dirname(nodePath.join(root, path)), {
      recursive: true,
    });
    fs.writeFileSync(nodePath.join(root, path), content);
  };
  for (const directory of [".", "apps/web", "apps/docs"])
    write(
      `${directory}/package.json`,
      JSON.stringify(
        listedBy.includes(directory)
          ? { devDependencies: { [PACKAGE]: "*" } }
          : {},
      ),
    );
  write(
    `node_modules/${PACKAGE}/package.json`,
    JSON.stringify({
      name: PACKAGE,
      type: "module",
      exports: { "./compiler": "./compiler.js" },
    }),
  );
  const metadata = { home: { sourceCode: { "src/App.svelte": [usage] } } };
  write(
    `node_modules/${PACKAGE}/compiler.js`,
    `import fs from "node:fs";
export async function collectContext({ root }) {
  fs.mkdirSync(root + "/messages", { recursive: true });
  fs.writeFileSync(root + "/messages/en.metadata.json", ${JSON.stringify(JSON.stringify(metadata))});
}`,
  );
  return root;
}

function sourceCodeOf(root: string, app: string) {
  return sourceCodeByBundle({
    projectPath: nodePath.join(root, app, "project.inlang"),
    settings: {
      baseLocale: "en",
      locales: ["en", "de"],
      "plugin.inlang.messageFormat": {
        pathPattern: "./messages/{locale}.json",
      },
    } as ProjectSettings,
  });
}

test("the package that lists @generaltranslation/paraglide-js gets the code its compiler collects", async () => {
  const root = workspace(["apps/web"]);
  expect(await sourceCodeOf(root, "apps/web")).toEqual(
    new Map([["home", { "src/App.svelte": [usage] }]]),
  );
});

test("a package that doesn't list @generaltranslation/paraglide-js doesn't run the copy a sibling installed", async () => {
  const root = workspace(["apps/web"]);
  expect(await sourceCodeOf(root, "apps/docs")).toEqual(new Map());
  expect(
    fs.existsSync(nodePath.join(root, "apps/docs/messages/en.metadata.json")),
  ).toBe(false);
});

test("@generaltranslation/paraglide-js listed by the workspace root runs for each package", async () => {
  const root = workspace(["."]);
  expect(await sourceCodeOf(root, "apps/docs")).toEqual(
    new Map([["home", { "src/App.svelte": [usage] }]]),
  );
});
