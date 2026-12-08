import type { VariantRow } from "@inlang/sdk";
import { isDeepStrictEqual } from "node:util";
import {
  deserializePattern,
  serializePattern,
  withLineFeeds,
} from "../patternSerialization.js";
import type { TranslateBatchArgs } from "./types.js";

type Pattern = VariantRow["pattern"];
type Placeholder = Exclude<Pattern[number], { type: "text" }>;
type Annotation = NonNullable<
  Extract<Placeholder, { type: "expression" }>["annotation"]
>;

export type GtText = {
  source: string;
  /** The text's context, and how its placeholders are formatted. */
  context: string | undefined;
  /** The translation, serialized for `deserializePattern`. */
  decode: (translation: string) => string;
};

/**
 * Text GT's check reads as a placeholder or tag, such as "{city}" or
 * "Press <Enter>". GT would require it in the translation as it is, or at
 * least the braces of one it can't parse, such as "{your key}".
 */
const GT_SYNTAX = /[{}]|<\/?[A-Za-z0-9]/;

/** A variable name that braces can enclose. */
const VARIABLE_NAME = /^[^{}]+$/;

/** A tag name as GT's check finds a tag, up to a space, `/` or `>`. */
const TAG_NAME = /^[A-Za-z0-9][^\s/<>{}]*$/;

/**
 * A text as General Translation's own libraries send text: placeholders as
 * `{name}`, markup as tags, no HTML escaping. GT checks and corrects such
 * placeholders, and translates a `&` as text. Undefined, and the text is sent
 * as is, when its text reads as a placeholder or tag to GT, a placeholder has
 * a name GT can't, or GT would require a count the translation may write in
 * words.
 */
export function toGtText({
  text,
  context,
  mayOmitPlaceholder,
}: TranslateBatchArgs["texts"][string]): GtText | undefined {
  if (mayOmitPlaceholder) return undefined;
  const pattern = deserializePattern(withLineFeeds(text));
  /** Each placeholder by its token, with what GT accepts for it. */
  const placeholders = new Map<
    string,
    { part: Placeholder; accepted: string }
  >();
  let source = "";
  for (const part of pattern) {
    if (part.type === "text") {
      if (GT_SYNTAX.test(part.value)) return undefined;
      source += part.value;
      continue;
    }
    const spelling = spellingOf(part);
    if (spelling === undefined) return undefined;
    const taken = placeholders.get(spelling.token);
    if (taken && !isDeepStrictEqual(taken.part, part)) return undefined;
    placeholders.set(spelling.token, { part, accepted: spelling.accepted });
    source += spelling.token;
  }

  const tokens = [...placeholders.keys()];
  // `<icon></icon>` would read as `<icon>` and `</icon>` too
  if (tokens.some((a) => tokens.some((b) => a !== b && a.includes(b)))) {
    return undefined;
  }
  const accepted = [...placeholders.values()];
  // one group for each placeholder: the group that matched says which
  const matcher =
    accepted.length > 0
      ? new RegExp(accepted.map((p) => `(${p.accepted})`).join("|"), "g")
      : undefined;

  const formats = [...placeholders].flatMap(([token, { part }]) =>
    part.type === "expression" && part.annotation
      ? [`${token} is formatted with ${describe(part.annotation)}.`]
      : [],
  );
  return {
    source,
    context:
      [context, formats.join("\n")].filter(Boolean).join("\n\n") || undefined,
    decode(translation) {
      const parts: Pattern = [];
      let end = 0;
      for (const match of matcher ? translation.matchAll(matcher) : []) {
        const group = match.slice(1).findIndex((value) => value !== undefined);
        parts.push(
          { type: "text", value: translation.slice(end, match.index) },
          accepted[group]!.part,
        );
        end = match.index! + match[0].length;
      }
      parts.push({ type: "text", value: translation.slice(end) });
      return withLineFeeds(serializePattern(parts, {}));
    },
  };
}

/**
 * The token GT gets for a placeholder, and a regular expression of what GT's
 * check accepts for it: `{ name }`, `</link >`. Undefined for an expression
 * of a literal, which has no name, and for a name GT can't read.
 */
function spellingOf(
  part: Placeholder,
): { token: string; accepted: string } | undefined {
  if (part.type === "expression") {
    if (part.arg.type !== "variable-reference") return undefined;
    // GT reads `{ name }` as `{name}`
    const name = part.arg.name.trim();
    if (!VARIABLE_NAME.test(name)) return undefined;
    return {
      token: `{${name}}`,
      accepted: `\\{\\s*${escapeRegExp(name)}\\s*\\}`,
    };
  }
  if (!TAG_NAME.test(part.name)) return undefined;
  const name = escapeRegExp(part.name);
  const tag = (slash: string) => ({
    token: `<${slash}${part.name}>`,
    accepted: `<${slash}${name}\\s*>`,
  });
  switch (part.type) {
    case "markup-start":
      return tag("");
    case "markup-end":
      return tag("/");
    // GT's check reads `<icon/>` as text next to a `{name}`, but not a pair.
    // When it can't parse the text, it accepts `<icon/>` for the pair.
    case "markup-standalone":
      return {
        token: tag("").token + tag("/").token,
        accepted: `${tag("").accepted}${tag("/").accepted}|<${name}\\s*/>`,
      };
  }
}

/** An annotation as MessageFormat 2 writes it: `:number style=percent`. */
function describe({ name, options }: Annotation): string {
  return [
    `:${name}`,
    ...options.map(
      ({ name, value }) =>
        `${name}=${value.type === "literal" ? value.value : `$${value.name}`}`,
    ),
  ].join(" ");
}

function escapeRegExp(value: string): string {
  return value.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
}
