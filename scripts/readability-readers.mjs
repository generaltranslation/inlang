/**
 * Reads the user-facing text out of a file as a list of blocks.
 *
 * @typedef {object} Block
 * @property {string} text The text as a reader sees it.
 * @property {{ start: number, end: number }[]} opaque Ranges to read as one word, such as inline code.
 * @property {{ start: number, line: number }[]} lines Maps offsets in the text to source lines.
 * @property {number[]} [parentLines] The lines that the table, element and string around the text start on.
 */
import { fromMarkdown } from "mdast-util-from-markdown";
import { frontmatterFromMarkdown } from "mdast-util-frontmatter";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { frontmatter } from "micromark-extension-frontmatter";
import { gfm } from "micromark-extension-gfm";
import ts from "typescript";
import { isMap, isScalar, LineCounter, parseDocument } from "yaml";

/** @returns {Block[]} */
export function readBlocks(file, source) {
  if (/\.(md|txt)$/.test(file)) return [...markdownBlocks(source)];
  if (file.endsWith(".json")) return [...jsonBlocks(file, source)];
  return [...codeBlocks(file, source)];
}

/**
 * Reads the comments out of a file. Comments in code samples and strings are
 * not comments. JSON has none.
 *
 * @returns {{ text: string, line: number, endLine: number }[]}
 */
export function readComments(file, source) {
  if (/\.(md|txt)$/.test(file)) return [...markdownComments(source)];
  if (file.endsWith(".json")) return [];
  return [...codeComments(file, source)];
}

// Markdown

function parseMarkdown(source) {
  return fromMarkdown(source, {
    extensions: [gfm(), frontmatter()],
    mdastExtensions: [gfmFromMarkdown(), frontmatterFromMarkdown()],
  });
}

function* markdownComments(source, firstLine = 1) {
  yield* visit(parseMarkdown(source));

  function* visit(node) {
    const line = node.position.start.line + firstLine - 1;
    if (node.type === "html") {
      yield* htmlComments(node.value, line);
    } else if (node.type === "yaml") {
      for (const [index, text] of node.value.split("\n").entries()) {
        // Text that spans lines is indented, so this can't be part of a value.
        if (text.startsWith("#")) yield comment(text, line + 1 + index);
      }
    }
    for (const child of node.children ?? []) yield* visit(child);
  }
}

function* markdownBlocks(source, firstLine = 1) {
  yield* visit(parseMarkdown(source));

  function* visit(node) {
    const line = node.position.start.line + firstLine - 1;
    if (["paragraph", "heading", "tableCell"].includes(node.type)) {
      yield inlineText(node, firstLine);
      yield* altTexts(node);
    } else if (node.type === "html") {
      yield* htmlBlocks(node.value, line);
    } else if (node.type === "yaml") {
      yield* frontmatterBlocks(node.value, line + 1);
    } else if (node.type === "table") {
      for (const row of node.children) {
        yield* within(visit(row), line);
      }
    } else {
      for (const child of node.children ?? []) yield* visit(child);
    }
  }

  function* altTexts(node) {
    const line = node.position.start.line + firstLine - 1;
    if (["image", "imageReference"].includes(node.type) && node.alt) {
      yield plainText(node.alt, line);
    } else if (node.type === "html") {
      yield* htmlAttributeTexts(node.value, line);
    }
    for (const child of node.children ?? []) yield* altTexts(child);
  }
}

function inlineText(block, firstLine) {
  let text = "";
  const opaque = [];
  const lines = [];

  const visit = (node) => {
    let line = node.position.start.line + firstLine - 1;
    if (node.type === "text") {
      node.value.split("\n").forEach((part, index) => {
        if (index > 0) text += " ";
        lines.push({ start: text.length, line: line++ });
        // GitHub alert markers such as [!NOTE] are not prose.
        text += part.replace(/^\[![A-Z]+\]$/, "");
      });
    } else if (node.type === "inlineCode") {
      const start = text.length;
      lines.push({ start, line });
      text += node.value.replaceAll("\n", " ");
      if (text.length > start) opaque.push({ start, end: text.length });
    } else if (node.type === "break") {
      text += " ";
    } else {
      node.children?.forEach(visit);
    }
  };
  visit(block);

  return { text, opaque, lines };
}

function* htmlComments(html, firstLine) {
  for (const { 0: text, index } of html.matchAll(/<!--[\s\S]*?-->/g)) {
    yield comment(text, firstLine + countLines(html.slice(0, index)));
  }
}

/** Blanks out HTML that readers don't see, but keeps the line breaks. */
function hideInvisible(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/<(script|style|pre)\b[\s\S]*?<\/\1>/gi, blank);
}

function blank(text) {
  return text.replace(/[^\n]/g, " ");
}

const TEXT_ATTRIBUTES =
  /^(alt|aria-label|help-text|label|placeholder|title)$/;

/** The attributes that people read, such as the alternative text of images. */
function* htmlAttributeTexts(html, firstLine) {
  const tags = /<([a-z][\w-]*)(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
  const attributes = /([^\s"'<>/=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  for (const { 0: tag, 1: tagName, index } of hideInvisible(html).matchAll(
    tags
  )) {
    for (const attribute of tag.matchAll(attributes)) {
      const [, name, double, single] = attribute;
      const text = (double ?? single).replace(/\s+/g, " ").trim();
      const isText =
        TEXT_ATTRIBUTES.test(name.toLowerCase()) ||
        (name === "content" && tagName.toLowerCase() === "sl-tooltip");
      if (!isText || !text) continue;
      const before = html.slice(0, index + attribute.index);
      const tagLine = firstLine + countLines(html.slice(0, index));
      yield* within([plainText(text, firstLine + countLines(before))], tagLine);
    }
  }
}

function* htmlBlocks(html, firstLine) {
  const visible = hideInvisible(html);

  yield* htmlAttributeTexts(visible, firstLine);

  const inline = /^<\/?(a|b|code|em|i|img|kbd|small|span|strong|sub|sup)\b/i;
  // The text after these is not inside of them.
  const closed =
    /^<\/|\/>$|^<(area|base|br|col|embed|hr|input|link|meta|source|track|wbr)\b/i;
  const pieces = visible
    .replace(/<[^>]+>/g, (tag) => {
      if (inline.test(tag)) return blank(tag);
      return `\0${closed.test(tag) ? "" : "\x01"}${blank(tag)}`;
    })
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .split("\0");
  let line = firstLine;
  for (const marked of pieces) {
    const isInElement = marked.startsWith("\x01");
    const piece = marked.replace("\x01", "");
    const text = piece.trim().replace(/\s+/g, " ");
    const leading = piece.slice(0, piece.length - piece.trimStart().length);
    if (text) {
      const block = plainText(text, line + countLines(leading));
      if (isInElement) yield* within([block], line);
      else yield block;
    }
    line += countLines(piece);
  }
}

function* frontmatterBlocks(yaml, firstLine) {
  const lineCounter = new LineCounter();
  const { contents, errors } = parseDocument(yaml, { lineCounter });
  if (errors.length > 0) throw errors[0];
  if (!isMap(contents)) return;
  for (const { key, value } of contents.items) {
    if (!/^(og:)?(title|description|summary|image:alt)$/.test(key.value)) {
      continue;
    }
    if (!isScalar(value) || typeof value.value !== "string") continue;
    const text = value.value.replace(/\s+/g, " ").trim();
    const { line } = lineCounter.linePos(key.range[0]);
    if (text) yield plainText(text, firstLine + line - 1);
  }
}

// JSON

function* jsonBlocks(file, source) {
  JSON.parse(source); // Throws if it is invalid. TypeScript would not.
  const tree = ts.parseJsonText(file, source);
  const root = tree.statements[0]?.expression;
  for (const node of userFacingJson(file, root)) {
    const { line } = tree.getLineAndCharacterOfPosition(node.getStart(tree));
    yield plainText(node.text, line + 1);
  }
}

/** The string nodes that people read. */
function* userFacingJson(file, root) {
  if (file.includes("messages/")) {
    for (const { name, initializer } of properties(root)) {
      if (name.text !== "$schema") yield* stringNodes(initializer);
    }
  } else if (file.endsWith("table_of_contents.json")) {
    // Only the sections have titles. The page titles come from the pages.
    for (const section of root.elements) {
      yield* stringNodes(property(section, "title"));
    }
  } else {
    const description = property(root, "description");
    // The marketplace description has one entry for each language.
    yield* stringNodes(property(description, "en") ?? description);
  }
}

function properties(node) {
  return node && ts.isObjectLiteralExpression(node) ? node.properties : [];
}

function property(node, key) {
  return properties(node).find(({ name }) => name.text === key)?.initializer;
}

function* stringNodes(node) {
  if (!node) return;
  if (ts.isStringLiteral(node)) yield node;
  else if (ts.isArrayLiteralExpression(node)) {
    for (const element of node.elements) yield* stringNodes(element);
  } else {
    for (const { initializer } of properties(node)) {
      yield* stringNodes(initializer);
    }
  }
}

// TypeScript and JavaScript

const MESSAGE_CALLS =
  /^(addHelpText|argument|box|confirm|description|error|info|log|option|prompt\w*|requiredOption|success|warn|write)$/;
const MESSAGE_CLASSES = /(Error|^Option)$/;
/** CLI choices and ESLint rule messages. */
const MESSAGE_PROPERTIES = /^(description|hint|label|messages?)$/;

/** Attributes whose words are not prose. */
const STYLE_ATTRIBUTES = /^(class|className|\w+ClassName|style)$/;
/** A clause in capitals, or a whole statement in any case. */
const SQL_CLAUSE =
  /^(AND|CREATE|DELETE|FROM|INSERT|JOIN|LEFT|ON|OR|ORDER|SELECT|UPDATE|WHERE|WITH)\b/;
const SQL_STATEMENT =
  /^(select\b.+\bfrom\s+\S+\s.*\b(where|join|group by|order by|limit)\b|insert into\s+\S+\s*(\(|values\b|select\b)|update\s+\S+\s+set\s+\S+\s*=|delete from\s+\S+\s+where\b|create (table|index|view|trigger)\b.*[(;]|with\s+\w+\s+as\s*\()/i;

function parseCode(file, source) {
  return ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
}

/** Text that starts with a heading or contains a link is Markdown. */
function isMarkdown(text) {
  return /^# .*\n|\]\(https?:/.test(text);
}

function* codeComments(file, source) {
  const tree = parseCode(file, source);
  const lineAt = (position) =>
    tree.getLineAndCharacterOfPosition(position).line + 1;
  const seen = new Set();
  yield* visit(tree);

  function* visit(node) {
    const text = stringValue(node);
    if (text !== undefined && isMarkdown(text)) {
      yield* markdownComments(text, lineAt(node.getStart()));
    }
    if (isTagged(node, "html")) {
      const html = templateHtml(node.template);
      yield* htmlComments(html, lineAt(node.template.getStart()));
    }
    const children = node.getChildren();
    // Text between tags can contain "//", which is not a comment.
    if (children.length === 0 && !ts.isJsxText(node)) {
      for (const { pos, end } of [
        ...(ts.getLeadingCommentRanges(source, node.pos) ?? []),
        ...(ts.getTrailingCommentRanges(source, node.pos) ?? []),
      ]) {
        if (seen.has(pos)) continue;
        seen.add(pos);
        yield comment(source.slice(pos, end), lineAt(pos));
      }
    }
    for (const child of children) yield* visit(child);
  }
}

/**
 * Finds text that people read: arguments of errors, log calls and CLI options,
 * JSX text, and any other string that reads like prose.
 */
function* codeBlocks(file, source) {
  const tree = parseCode(file, source);
  const lineAt = (position) =>
    tree.getLineAndCharacterOfPosition(position).line + 1;
  yield* visit(tree, false);

  function* visit(node, isMessage) {
    const line = lineAt(node.getStart());
    const text = stringValue(node);
    if (text !== undefined) {
      if (isMarkdown(text)) {
        yield* within(markdownBlocks(text, line), line);
      } else if (isMessage || !isSqlStatement(text)) {
        const isText = isMessage ? hasSeveralWords : looksLikeProse;
        yield* within(messageBlocks(node, text, isText, lineAt), line);
      }
      if (!ts.isTemplateExpression(node)) return;
      isMessage = false;
    } else if (isTagged(node, "css") || isTagged(node, "sql")) {
      return;
    } else if (isTagged(node, "html")) {
      const html = templateHtml(node.template);
      const blocks = htmlBlocks(html, lineAt(node.template.getStart()));
      yield* within(blocks, line);
      // The expressions can hold more templates.
      for (const { expression } of node.template.templateSpans ?? []) {
        yield* visit(expression, false);
      }
      return;
    } else if (ts.isJsxText(node)) {
      const prose = node.text.replace(/\s+/g, " ").trim();
      if (prose) yield plainText(prose, line);
    } else if (ts.isJsxAttribute(node)) {
      if (STYLE_ATTRIBUTES.test(node.name.getText())) return;
      isMessage = TEXT_ATTRIBUTES.test(node.name.getText());
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = ts.isPropertyAccessExpression(callee) ? callee.name : callee;
      isMessage ||=
        MESSAGE_CALLS.test(name.getText()) ||
        (name.kind === ts.SyntaxKind.SuperKeyword && isInErrorClass(node));
    } else if (ts.isNewExpression(node)) {
      isMessage = MESSAGE_CLASSES.test(node.expression.getText());
    } else if (ts.isPropertyAssignment(node)) {
      isMessage ||= MESSAGE_PROPERTIES.test(node.name.getText());
    } else if (ts.isFunctionLike(node)) {
      isMessage = false;
    }
    for (const child of node.getChildren()) yield* visit(child, isMessage);
  }
}

/**
 * Splits a message into lines, because a line break ends a sentence in help
 * texts and reports. Lines that start with `$` are example commands.
 */
function* messageBlocks(node, text, isText, lineAt) {
  const literals = [...literalsOf(node)];
  const sourceLineAt = (offset) => lineAt(positionInSource(literals, offset));
  let start = 0;
  for (const part of text.split("\n")) {
    const end = start + part.length;
    const prose = collapse(part).trim();
    if (!prose.startsWith("$ ") && isText(prose)) {
      const lines = [{ start: 0, line: sourceLineAt(start) }];
      // Joined strings can be on different lines.
      for (const literal of literals) {
        if (literal.start <= start || literal.start >= end) continue;
        const before = collapse(text.slice(start, literal.start)).trimStart();
        lines.push({ start: before.length, line: sourceLineAt(literal.start) });
      }
      yield { ...plainText(prose), lines };
    }
    start = end + 1;
  }
}

function collapse(text) {
  return text.replace(/\s+/g, " ");
}

/** The literals that make up a string's value, and where each starts in it. */
function* literalsOf(node, start = 0) {
  if (ts.isStringLiteralLike(node)) {
    yield { node, start };
  } else if (ts.isTemplateExpression(node)) {
    for (const part of [
      node.head,
      ...node.templateSpans.map(({ literal }) => literal),
    ]) {
      yield { node: part, start };
      start += part.text.length + 1; // The expression is an `X` in the value.
    }
  } else if (stringValue(node) !== undefined) {
    yield* literalsOf(node.left, start);
    const left = stringValue(node.left) ?? "X";
    yield* literalsOf(node.right, start + left.length);
  }
}

/** Where the text at an offset of a string's value is in the source. */
function positionInSource(literals, offset) {
  const { node, start } =
    literals.findLast((literal) => literal.start <= offset) ?? literals[0];
  const raw = node.getText();
  // Escaped line breaks don't start a new source line.
  if (countLines(raw) !== countLines(node.text)) return node.getStart();
  const breaks = countLines(node.text.slice(0, offset - start));
  const before = raw.split("\n").slice(0, breaks).join("\n");
  return node.getStart() + before.length + (breaks > 0 ? 1 : 0);
}

function isInErrorClass(node) {
  const parent = ts.findAncestor(node, ts.isClassLike);
  return !!parent?.heritageClauses?.some(
    ({ token, types }) =>
      token === ts.SyntaxKind.ExtendsKeyword &&
      MESSAGE_CLASSES.test(types[0].expression.getText())
  );
}

/** Whether a node is a Lit template, such as html`<p>Text</p>`. */
function isTagged(node, tag) {
  return ts.isTaggedTemplateExpression(node) && node.tag.getText() === tag;
}

/** The HTML of a template, with `X` and the same line breaks for expressions. */
function templateHtml(template) {
  if (ts.isNoSubstitutionTemplateLiteral(template)) return template.text;
  const source = template.getSourceFile().text;
  return template.templateSpans.reduce((html, { expression, literal }) => {
    // Everything between the braces, including space around the expression.
    const inside = source.slice(expression.pos, literal.getStart());
    return `${html}X${"\n".repeat(countLines(inside))}${literal.text}`;
  }, template.head.text);
}

/** The value of a string, with `X` in place of anything only known at runtime. */
function stringValue(node) {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return node.templateSpans.reduce(
      (text, span) => `${text}X${span.literal.text}`,
      node.head.text
    );
  }
  if (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.PlusToken
  ) {
    const left = stringValue(node.left);
    const right = stringValue(node.right);
    if (left === undefined && right === undefined) return undefined;
    return (left ?? "X") + (right ?? "X");
  }
  return undefined;
}

function hasSeveralWords(text) {
  return text.includes(" ");
}

function isSqlStatement(text) {
  return SQL_STATEMENT.test(text.replace(/\s+/g, " ").trim());
}

/** Whether a string that isn't known to be a message reads like one. */
function looksLikeProse(text) {
  const words = text.split(" ");
  if (words.length < 4 || SQL_CLAUSE.test(text)) return false;
  if (/^[A-Z][^;{}]*[.!?:]$/.test(text)) return true;
  // Class names and code have few plain words.
  const plain = words.filter((word) =>
    /^["'(]?[A-Za-z][a-z]*('[a-z]+)?["')]?[.,:;!?]*$/.test(word)
  );
  return plain.length >= 4 && plain.length / words.length > 0.6;
}

// Shared

/** Adds the line that something around the blocks starts on. */
function* within(blocks, line) {
  for (const block of blocks) {
    yield { ...block, parentLines: [...(block.parentLines ?? []), line] };
  }
}

function comment(text, line) {
  return { text, line, endLine: line + countLines(text) };
}

/** Text without markup. Code, placeholders and URLs read as one word. */
function plainText(text, line) {
  const opaque = [];
  for (const match of text.matchAll(
    /`[^`]+`|\{\w+\}|https?:\/\/[^\s)]*[^\s).,]/g
  )) {
    opaque.push({ start: match.index, end: match.index + match[0].length });
  }
  return { text, opaque, lines: [{ start: 0, line }] };
}

function countLines(text) {
  return text.split("\n").length - 1;
}
