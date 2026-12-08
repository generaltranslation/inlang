import { expect, test } from "vitest";
import type { Pattern } from "@inlang/sdk";
import {
  deserializePattern,
  serializePattern,
} from "../patternSerialization.js";
import { toGtText } from "./gtText.js";

const variable = (name: string): Pattern[number] => ({
  type: "expression",
  arg: { type: "variable-reference", name },
});

const gtTextOf = (pattern: Pattern) => toGtText(serializePattern(pattern, {}));

const decoded = (pattern: Pattern, translation: string) =>
  deserializePattern(gtTextOf(pattern)!.decode(translation));

test("reads placeholders back in any order", () => {
  const pattern: Pattern = [
    { type: "text", value: "Showing " },
    variable("shown"),
    { type: "text", value: " of " },
    variable("total"),
  ];
  expect(gtTextOf(pattern)?.source).toBe("Showing {shown} of {total}");
  expect(decoded(pattern, "全{total}件中{shown}件")).toEqual([
    { type: "text", value: "全" },
    variable("total"),
    { type: "text", value: "件中" },
    variable("shown"),
    { type: "text", value: "件" },
  ]);
});

test("reads a placeholder between angle brackets", () => {
  const pattern: Pattern = [
    { type: "text", value: "Sent to <" },
    variable("email"),
    { type: "text", value: ">" },
  ];
  expect(decoded(pattern, "Gesendet an <{email}>")).toEqual([
    { type: "text", value: "Gesendet an <" },
    variable("email"),
    { type: "text", value: ">" },
  ]);
});

test("sends markup as tags and restores its options", () => {
  const icon: Pattern[number] = { type: "markup-standalone", name: "icon" };
  const start: Pattern[number] = {
    type: "markup-start",
    name: "link",
    options: [{ name: "to", value: { type: "literal", value: "/privacy" } }],
  };
  const end: Pattern[number] = { type: "markup-end", name: "link" };
  const pattern: Pattern = [
    icon,
    { type: "text", value: " Read our " },
    start,
    { type: "text", value: "privacy policy" },
    end,
  ];
  expect(gtTextOf(pattern)?.source).toBe(
    "<icon/> Read our <link>privacy policy</link>",
  );
  expect(
    decoded(pattern, "<icon/> Lies unsere <link>Datenschutzerklärung</link>"),
  ).toEqual([
    icon,
    { type: "text", value: " Lies unsere " },
    start,
    { type: "text", value: "Datenschutzerklärung" },
    end,
  ]);
});

test("uses one token for a placeholder the text repeats", () => {
  const pattern: Pattern = [
    variable("name"),
    { type: "text", value: ", " },
    variable("name"),
  ];
  expect(gtTextOf(pattern)?.source).toBe("{name}, {name}");
  expect(decoded(pattern, "{name} – {name}")).toEqual([
    variable("name"),
    { type: "text", value: " – " },
    variable("name"),
  ]);
});

test("isn't used when the text contains a token or two placeholders would share one", () => {
  expect(
    gtTextOf([{ type: "text", value: "Type {name}: " }, variable("name")]),
  ).toBeUndefined();
  const link = (to: string): Pattern[number] => ({
    type: "markup-start",
    name: "link",
    options: [{ name: "to", value: { type: "literal", value: to } }],
  });
  const end: Pattern[number] = { type: "markup-end", name: "link" };
  expect(
    gtTextOf([
      link("/terms"),
      { type: "text", value: "Terms" },
      end,
      { type: "text", value: " and " },
      link("/privacy"),
      { type: "text", value: "Privacy" },
      end,
    ]),
  ).toBeUndefined();
});
