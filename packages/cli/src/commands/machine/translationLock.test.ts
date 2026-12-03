import { expect, test } from "vitest";
import type { BundleNested } from "@inlang/sdk";
import fs from "node:fs";
import os from "node:os";
import nodePath from "node:path";
import { sourceHash, writeLock } from "./translationLock.js";

const bundle = (
  declarations: BundleNested["declarations"],
  locale = "en",
): BundleNested => ({
  id: "b",
  declarations,
  messages: [
    {
      id: "m",
      bundle_id: "b",
      locale,
      selectors: [],
      variants: [
        {
          id: "v",
          message_id: "m",
          matches: [],
          pattern: [
            {
              type: "expression",
              arg: { type: "variable-reference", name: "first" },
            },
            {
              type: "expression",
              arg: { type: "variable-reference", name: "last" },
            },
          ],
        },
      ],
    },
  ],
});
const first = { type: "input-variable", name: "first" } as const;
const last = { type: "input-variable", name: "last" } as const;

test("the source hash doesn't depend on the order the plugin read the declarations in", () => {
  expect(sourceHash(bundle([first, last]), "en")).toBe(
    sourceHash(bundle([last, first]), "en"),
  );
});

test("the same source message in another locale is another source", () => {
  expect(sourceHash(bundle([first, last], "en"), "en")).not.toBe(
    sourceHash(bundle([first, last], "de"), "de"),
  );
});

test("an empty lock is written as an empty object", async () => {
  const dir = fs.mkdtempSync(nodePath.join(os.tmpdir(), "lock-"));
  try {
    const path = nodePath.join(dir, "project.translations.lock.json");
    await writeLock(path, { de: {} });
    expect(fs.readFileSync(path, "utf8")).toBe("{}\n");
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});
