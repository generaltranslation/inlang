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
 * A text as General Translation's own libraries send text: placeholders as
 * `{name}`, markup as tags, no HTML escaping. GT checks and corrects such
 * placeholders, and translates a `&` as text. Undefined, and the text is sent
 * as is, when a token could be read two ways or GT would require a count the
 * translation may write in words.
 */
export function toGtText({
  text,
  context,
  mayOmitPlaceholder,
}: TranslateBatchArgs["texts"][string]): GtText | undefined {
  if (mayOmitPlaceholder) return undefined;
  const pattern = deserializePattern(withLineFeeds(text));
  const placeholders = new Map<string, Placeholder>();
  let source = "";
  for (const part of pattern) {
    if (part.type === "text") {
      source += part.value;
      continue;
    }
    const token = tokenOf(part);
    if (token === undefined) return undefined;
    const taken = placeholders.get(token);
    if (taken && !isDeepStrictEqual(taken, part)) return undefined;
    placeholders.set(token, part);
    source += token;
  }

  const tokens = [...placeholders.keys()];
  // `<icon></icon>` would read as `<icon>` and `</icon>` too
  if (tokens.some((a) => tokens.some((b) => a !== b && a.includes(b)))) {
    return undefined;
  }
  // the capture group keeps each token, at an odd index of `split`
  const splitter =
    tokens.length > 0
      ? new RegExp(`(${tokens.map(regExpOf).join("|")})`)
      : undefined;
  for (const part of pattern) {
    if (part.type === "text" && splitter?.test(part.value)) return undefined;
  }

  const formats = [...placeholders].flatMap(([token, part]) =>
    part.type === "expression" && part.annotation
      ? [`${token} is formatted with ${describe(part.annotation)}.`]
      : [],
  );
  return {
    source,
    context:
      [context, formats.join("\n")].filter(Boolean).join("\n\n") || undefined,
    decode(translation) {
      const parts: Pattern = splitter
        ? translation
            .split(splitter)
            .map((value, index) =>
              index % 2 === 1
                ? placeholders.get(value.replace(/\s/g, ""))!
                : { type: "text", value },
            )
        : [{ type: "text", value: translation }];
      return withLineFeeds(serializePattern(parts, {}));
    },
  };
}

/** Undefined for an expression of a literal, which has no name. */
function tokenOf(part: Placeholder): string | undefined {
  switch (part.type) {
    case "expression":
      return part.arg.type === "variable-reference"
        ? `{${part.arg.name}}`
        : undefined;
    case "markup-start":
      return `<${part.name}>`;
    case "markup-end":
      return `</${part.name}>`;
    // GT's check reads `<icon/>` as text next to a `{name}`, but not a pair
    case "markup-standalone":
      return `<${part.name}></${part.name}>`;
  }
}

/** A token as a regular expression; GT accepts `{ name }` for `{name}`. */
function regExpOf(token: string): string {
  return token.startsWith("{")
    ? `\\{\\s*${escapeRegExp(token.slice(1, -1))}\\s*\\}`
    : escapeRegExp(token);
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
