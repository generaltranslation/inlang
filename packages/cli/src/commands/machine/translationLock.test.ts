import { expect, test } from "vitest";
import type { BundleNested } from "@inlang/sdk";
import { targetHash } from "./translationLock.js";

type Message = BundleNested["messages"][number];

test("the hash keeps the order of the variants, not their ids: runtimes select the first that matches", () => {
  // `gender=male, tone=*` and `gender=*, tone=formal` both match a formal male
  const male = (id: string): Message["variants"][number] => ({
    id,
    message_id: "m",
    matches: [
      { type: "literal-match", key: "gender", value: "male" },
      { type: "catchall-match", key: "tone" },
    ],
    pattern: [{ type: "text", value: "Er" }],
  });
  const formal = (id: string): Message["variants"][number] => ({
    id,
    message_id: "m",
    matches: [
      { type: "catchall-match", key: "gender" },
      { type: "literal-match", key: "tone", value: "formal" },
    ],
    pattern: [{ type: "text", value: "Sie" }],
  });
  const hash = (variants: Message["variants"]) =>
    targetHash({
      id: "m",
      bundle_id: "b",
      locale: "de",
      selectors: [
        { type: "variable-reference", name: "gender" },
        { type: "variable-reference", name: "tone" },
      ],
      variants,
    });

  expect(hash([male("1"), formal("2")])).not.toBe(
    hash([male("2"), formal("1")]),
  );
  expect(hash([male("1"), formal("2")])).toBe(hash([formal("4"), male("3")]));
});
