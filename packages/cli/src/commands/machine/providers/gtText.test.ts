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

const gtTextOf = (pattern: Pattern, context?: string) =>
  toGtText({ text: serializePattern(pattern, {}), context });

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

test("reads a placeholder with or without the spaces GT accepts", () => {
  // the message-format plugin keeps `Hi { name }!` as is: variable " name "
  const pattern: Pattern = [
    { type: "text", value: "Hi " },
    variable(" name "),
    { type: "text", value: "!" },
  ];
  expect(gtTextOf(pattern)?.source).toBe("Hi {name}!");
  for (const translation of ["Hallo {name}!", "Hallo { name }!"]) {
    expect(decoded(pattern, translation)).toEqual([
      { type: "text", value: "Hallo " },
      variable(" name "),
      { type: "text", value: "!" },
    ]);
  }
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
  // GT checks an empty pair next to a {name}, but not <icon/>
  expect(gtTextOf(pattern)?.source).toBe(
    "<icon></icon> Read our <link>privacy policy</link>",
  );
  // GT accepts a space before `>`, and `<icon/>` when it can't parse the text
  for (const translation of [
    "<icon></icon> Lies unsere <link>Datenschutzerklärung</link>",
    "<icon ></icon > Lies unsere <link >Datenschutzerklärung</link >",
    "<icon /> Lies unsere <link>Datenschutzerklärung</link>",
  ]) {
    expect(decoded(pattern, translation)).toEqual([
      icon,
      { type: "text", value: " Lies unsere " },
      start,
      { type: "text", value: "Datenschutzerklärung" },
      end,
    ]);
  }
});

test("keeps line feeds and the spaces after them", () => {
  const pattern: Pattern = [{ type: "text", value: "Steps:\n  indented" }];
  expect(gtTextOf(pattern)?.source).toBe("Steps:\n  indented");
  expect(decoded(pattern, "Schritte:\n  eingerückt")).toEqual([
    { type: "text", value: "Schritte:\n  eingerückt" },
  ]);
});

test("adds how placeholders are formatted to the context", () => {
  const rate: Pattern[number] = {
    type: "expression",
    arg: { type: "variable-reference", name: "rate" },
    annotation: {
      type: "function-reference",
      name: "number",
      options: [
        { name: "style", value: { type: "literal", value: "percent" } },
      ],
    },
  };
  const gtText = gtTextOf([rate, { type: "text", value: " off" }], "A sale");
  expect(gtText?.source).toBe("{rate} off");
  expect(gtText?.context).toBe(
    "A sale\n\n{rate} is formatted with :number style=percent.",
  );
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

test("isn't used when the text reads as a placeholder or two placeholders would share one", () => {
  // GT would require `{city}` as it is
  expect(
    gtTextOf([
      { type: "text", value: "Enter {city} in " },
      variable("country"),
    ]),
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
  // `<link></link>` would read as the standalone link
  expect(
    gtTextOf([
      { type: "markup-standalone", name: "link" },
      link("/terms"),
      end,
    ]),
  ).toBeUndefined();
});

test("isn't used for a placeholder name GT can't read", () => {
  // as i18next reads `{{a }x}}` and `{{}}`, and message-format `{#a>b}`
  for (const part of [
    variable("a }x"),
    variable(""),
    { type: "markup-standalone", name: "a>b" },
    { type: "markup-standalone", name: "_icon" },
  ] satisfies Pattern) {
    expect(gtTextOf([{ type: "text", value: "Hi " }, part])).toBeUndefined();
  }
});
