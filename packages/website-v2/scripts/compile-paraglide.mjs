import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "@inlang/paraglide-js";

const websiteDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

/**
 * Compiles Paraglide JS with the exact same routing/cookie strategy as
 * `vite.config.ts` so `lint` and `translate.mjs` never overwrite `src/paraglide`
 * with Paraglide's default locale strategy.
 */
export async function compileParaglide() {
  const settingsPath = path.join(websiteDir, "project.inlang/settings.json");
  const settings = JSON.parse(readFileSync(settingsPath, "utf8"));
  const locales = Array.isArray(settings.locales) ? settings.locales : ["en"];

  await compile({
    project: path.join(websiteDir, "project.inlang"),
    outdir: path.join(websiteDir, "src/paraglide"),
    emitTsDeclarations: true,
    cookieName: "PARAGLIDE_LOCALE",
    strategy: ["url", "cookie", "preferredLanguage", "baseLocale"],
    urlPatterns: [
      {
        pattern: "/schema/:path(.*)?",
        localized: locales.map((locale) => [locale, "/schema/:path(.*)?"]),
      },
      {
        pattern: "/relay/:path(.*)?",
        localized: locales.map((locale) => [locale, "/relay/:path(.*)?"]),
      },
      {
        pattern: "/",
        localized: locales.map((locale) => [locale, `/${locale}`]),
      },
      {
        pattern: "/:path(.*)?",
        localized: locales.map((locale) => [locale, `/${locale}/:path(.*)?`]),
      },
    ],
  });
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await compileParaglide();
}
