import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prepareI18n } from "./prepare-i18n.mjs";

const websiteDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const binDir = path.join(websiteDir, "node_modules", ".bin");
const forceTranslate = process.argv.includes("--force");

prepareI18n();

if (!process.env.GT_API_KEY && !forceTranslate) {
  console.log(
    "translate: GT_API_KEY is not set; skipping GT translation (localized routes will fall back to English)",
  );
  process.exit(0);
}

function runLocalBin(name, args) {
  const binPath = path.join(binDir, name);
  execFileSync(binPath, args, {
    cwd: websiteDir,
    stdio: "inherit",
    env: process.env,
  });
}

// 1. Compile Paraglide first on fresh CI checkouts so src/paraglide exists for paraglide-context.
runLocalBin("paraglide-js", [
  "compile",
  "--project",
  "./project.inlang",
  "--outdir",
  "./src/paraglide",
  "--emit-ts-declarations",
]);

// 2. Collect source-code context around every Paraglide message call so GT
// translates messages/en.json with full UI context (messages/en.metadata.json).
runLocalBin("paraglide-context", []);

// 3. Translate UI messages (messages/[locale].json) and staged docs/blog Markdown.
runLocalBin("gt", ["translate"]);
