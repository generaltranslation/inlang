import type { VariantRow } from "@inlang/sdk";
import { isDeepStrictEqual } from "node:util";
import {
  deserializePattern,
  serializePattern,
} from "../patternSerialization.js";

type Pattern = VariantRow["pattern"];
type Placeholder = Exclude<Pattern[number], { type: "text" }>;

export type GtText = {
  source: string;
  /** The translation, serialized like the text `toGtText` got. */
  decode: (translation: string) => string;
};

/**
 * A `serializePattern` text as General Translation's own libraries send
 * text: placeholders as `{name}`, markup as tags, no HTML escaping. GT
 * checks and corrects such placeholders, and translates a `&` as text.
 * Undefined when a token could be read two ways: the text is sent as is.
 */
export function toGtText(text: string): GtText | undefined {
  const pattern = deserializePattern(text);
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
  for (const part of pattern) {
    if (part.type !== "text") continue;
    if (tokens.some((token) => part.value.includes(token))) return undefined;
  }

  // the capture group keeps each token, at an odd index of `split`
  const splitter =
    tokens.length > 0
      ? new RegExp(`(${tokens.map(escapeRegExp).join("|")})`)
      : undefined;
  return {
    source,
    decode(translation) {
      if (!splitter) {
        return serializePattern([{ type: "text", value: translation }], {});
      }
      const parts = translation
        .split(splitter)
        .map((value, index): Pattern[number] =>
          index % 2 === 1 ? placeholders.get(value)! : { type: "text", value },
        );
      return serializePattern(parts, {});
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
    case "markup-standalone":
      return `<${part.name}/>`;
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
}
