// Run with: node --test scripts/lint-readability.test.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("lint-readability.mjs", import.meta.url));

/** Lints files in a new repository. Returns the places of the errors, or of what `pattern` finds. */
function lint(
  files,
  paths = Object.keys(files),
  pattern = /^(\S+:\d+) error/gm,
) {
  const cwd = mkdtempSync(join(tmpdir(), "lint-readability-"));
  try {
    execFileSync("git", ["init", "-q"], { cwd });
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(join(cwd, dirname(path)), { recursive: true });
      writeFileSync(join(cwd, path), content);
    }
    const { stdout, stderr } = spawnSync("node", [SCRIPT, ...paths], {
      cwd,
      encoding: "utf8",
    });
    assert.equal(stderr, "");
    return [...stdout.matchAll(pattern)].map(([, at]) => at);
  } finally {
    rmSync(cwd, { recursive: true });
  }
}

test("finds blocking wording in Markdown", () => {
  assert.deepEqual(lint({ "a.md": "Fine.\n\nThis is very important.\n" }), [
    "a.md:3",
  ]);
});

test("reads llms.txt as Markdown, and no other text files", () => {
  const text =
    "# Docs\n\n- [A](https://example.com/very): This is very important.\n";
  const files = { "public/llms.txt": text, "public/robots.txt": text };
  assert.deepEqual(lint(files), ["public/llms.txt:3"]);
});

test("accepts any reason to ignore a block, but needs one", () => {
  const ignore = (reason) =>
    lint({
      "a.md": `<!-- readability-ignore: ${reason}-->\n\nThis is very important.\n`,
    });
  assert.deepEqual(ignore("quotes the specification "), []);
  assert.deepEqual(ignore('"quotes" the specification '), []);
  assert.deepEqual(ignore("`--flag` is a name "), []);
  assert.deepEqual(ignore(""), ["a.md:1", "a.md:3"]);
});

test("ignores a whole table, and only that table", () => {
  const table = "| A |\n| - |\n| One |\n| This is very important. |\n";
  const ignore = "<!-- readability-ignore: quotes the specification -->\n\n";
  assert.deepEqual(lint({ "a.md": table }), ["a.md:4"]);
  assert.deepEqual(lint({ "a.md": `${ignore}${table}\n${table}` }), [
    "a.md:11",
  ]);
});

test("ignores a whole string or HTML element", () => {
  const ignore = "readability-ignore: quotes the specification";
  const text = "\nThis is very important.\n\nThis is very important.\n";
  const source = `// ${ignore}
console.log(\`${text}\`);
console.log(\`${text}\`);
`;
  assert.deepEqual(lint({ "a.ts": source }), ["a.ts:8", "a.ts:10"]);
  const html = "<p>\n  This is very important.\n</p>\n";
  assert.deepEqual(lint({ "a.md": `<!-- ${ignore} -->\n${html}${html}` }), [
    "a.md:6",
  ]);
});

test("ignores the attributes of a tag that spans lines", () => {
  const input = '<input\n  placeholder="This is very important"\n/>\n';
  const ignore = "<!-- readability-ignore: quotes the specification -->\n";
  assert.deepEqual(lint({ "a.md": `${ignore}${input}${input}` }), ["a.md:6"]);
});

test("ignores an element, but not the ones after it", () => {
  const source = `const view = html\`<div>
  <!-- readability-ignore: quotes the specification -->
  <p>This is very important.</p>
  <span>This is very important.</span>
  <!-- readability-ignore: quotes the specification -->
  <br />
  This is very important.
</div>\`;
`;
  assert.deepEqual(lint({ "a.ts": source }), ["a.ts:4", "a.ts:7"]);
});

test("ignores a whole string of Markdown", () => {
  const text = `See [this](https://example.com).

This is very important.

| This is very important. |
| - |
`;
  const source = `// readability-ignore: quotes the specification
const a = \`${text}\`;
const b = \`${text}\`;
`;
  assert.deepEqual(lint({ "a.ts": source }), ["a.ts:11", "a.ts:13"]);
});

test("reports invalid JSON", () => {
  const files = { "package.json": '{"description": "Fine" "name": "a"}' };
  assert.deepEqual(lint(files), ["package.json:1"]);
});

test("reports a file it can't read and checks the others", () => {
  assert.deepEqual(
    lint({
      "a.md": "---\ntitle: One\ntitle: Two\n---\n",
      "b.md": "This is very important.\n",
    }),
    ["a.md:1", "b.md:1"]
  );
});

test("reports the line of repeated and escaped JSON text", () => {
  const messages = `{
  "$schema": "This is very important.",
  "a": "This is very important.",
  "b": "This is very important.",
  "c": [{ "match": { "x": "This \\u2014 is very important." } }]
}`;
  assert.deepEqual(lint({ "messages/en.json": messages }), [
    "messages/en.json:3",
    "messages/en.json:4",
    "messages/en.json:5",
  ]);
});

test("reads descriptions and section titles, and skips other JSON", () => {
  const files = {
    "docs/table_of_contents.json":
      '[\n{ "title": "This is very important.", "pages": [] }]',
    "package.json": '{\n"description": "This is very important." }',
    "marketplace-manifest.json":
      '{ "description": {\n"en": "This is very important." } }',
    "tsconfig.json": '{ /* comment */ "description": "This is very bad." }',
  };
  assert.deepEqual(lint(files, ["."]).sort(), [
    "docs/table_of_contents.json:2",
    "marketplace-manifest.json:2",
    "package.json:2",
  ]);
});

test("reads help texts, errors and diagnostics", () => {
  const source = `cli.addHelpText("after", \`
This is fine.
This is very important.

Examples:
  $ inlang very important\`);
class PluginImportError extends PluginError {
  constructor(options) {
    super(
      \`This is very important, \${
        options.plugin
      }:\\n\\n\${options.cause}\`
    );
  }
}
const diagnostic = { message: \`The message is very wrong {\${name}} there\` };
class Other extends Base {
  constructor() {
    super("very important");
  }
}
`;
  assert.deepEqual(lint({ "a.ts": source }), ["a.ts:3", "a.ts:10", "a.ts:16"]);
});

test("reads the visible text of Lit templates", () => {
  const source = `const view = html\`<div class="very important" @click=\${() => {
  save();
}}>
  <style>.very { content: "very important"; }</style>
  <p>This is very important.</p>
  \${open
    ? html\`<p>
        This is very important.
      </p>\`
    : undefined}
</div>\`;
const styles = css\`.very { color: red; }\`;
`;
  assert.deepEqual(lint({ "a.ts": source }), ["a.ts:5", "a.ts:8"]);
});

test("reads CLI output and messages in variables", () => {
  const source = `process.stdout.write("This is very important\\n");
env.write(\`
This is very important, \${name}
\`);
const hint = \`remove the very old project ID from \${file} and run again\`;
const classes = "very flex mt-4 px-2 w-full max-w-7xl gap-10";
const query = "SELECT very FROM messages WHERE id IS NOT NULL";
`;
  assert.deepEqual(lint({ "a.ts": source }), ["a.ts:1", "a.ts:3", "a.ts:5"]);
});

test("does not read class names and SQL as prose", () => {
  const source = `const table = <table className="ui very basic table" />;
const row = <tr className={cn("ui very basic row")} title="A very basic row" />;
const a = "select very from messages where id is not null";
const b = sql\`update messages set very = null\`;
const c = \`
  select very from messages
  where the text is very long
\`;
const d = "Select a very important file";
const e = "Select a very large file from disk.";
const f = "Insert into the very large table";
`;
  assert.deepEqual(lint({ "a.tsx": source }), [
    "a.tsx:2",
    "a.tsx:9",
    "a.tsx:10",
    "a.tsx:11",
  ]);
});

test("reports the line of each joined string", () => {
  const source = `throw new Error(
  "This is fine,   " +
    name +
    " and this is \\n" +
    \`fine, \${
      name
    } \` +
    "but this is very important." +
    "\\nThis is very important."
);
`;
  assert.deepEqual(lint({ "a.ts": source }), ["a.ts:8", "a.ts:9"]);
});

test("reads the attributes of Lit templates that people see", () => {
  const source = `const view = html\`
  <input class="very" placeholder="This is very important" />
  <sl-tooltip content="This is very important"></sl-tooltip>
  <meta content="This is very important" />
  <button aria-label="This is very important"></button>\`;
`;
  assert.deepEqual(lint({ "a.ts": source }), ["a.ts:2", "a.ts:3", "a.ts:5"]);
});

test("counts the lines around the expressions of Lit templates", () => {
  const source = `const view = html\`<p>
  \${
    name // the user
  }
  </p>
  <p>This is very important.</p>\`;
`;
  assert.deepEqual(lint({ "a.ts": source }), ["a.ts:6"]);
});

test("ignores text in Lit templates", () => {
  const source = `const view = html\`<div>
  \${open
    ? html\`<!-- readability-ignore: quotes the specification -->
        <p>This is very important.</p>\`
    : undefined
  }
  <!-- readability-ignore: quotes the specification -->
  <p>This is very important.</p>
  <p>This is very important.</p>
</div>\`;
`;
  assert.deepEqual(lint({ "a.ts": source }), ["a.ts:9"]);
});

test("skips tests and test utilities", () => {
  const source = 'throw new Error("This is very important.");\n';
  const names = ["a.test.ts", "a.test-d.ts", "a.test-util.ts", "b.ts"];
  const files = Object.fromEntries(names.map((name) => [name, source]));
  assert.deepEqual(lint(files), ["b.ts:1"]);
});

test("grades sentences at the Technical level", () => {
  const files = {
    // Hard at gt-grader's default level, which starts at 10.
    "normal.md":
      "Missing translations have no automatic fix until a translation provider is available.\n",
    "hard.md":
      "Plugins import and export formats like JSON, ICU MessageFormat v1, i18next, and XLIFF for compatibility with existing translation files and runtimes.\n",
    "very-hard.md":
      "If files has the file that an exported file replaces, keep the text of every entry whose message didn't change, the key order of the file and its formatting (indentation, final newline, line endings), and only write the entries that changed, were added or were removed.\n",
  };
  const paths = ["--warnings", ...Object.keys(files)];
  assert.deepEqual(lint(files, paths), ["very-hard.md:1"]);
  assert.deepEqual(lint(files, paths, /^(\S+:\d+) warning \(difficulty/gm), [
    "hard.md:1",
  ]);
});
