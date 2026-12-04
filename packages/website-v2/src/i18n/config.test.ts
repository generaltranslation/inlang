import { describe, expect, it } from "vitest";
import {
  buildLocalizedLinks,
  extractLocaleFromPathname,
  isNonLocalizedPath,
  pickLocaleFromAcceptLanguage,
  resolveLocaleVariantRedirect,
  stripLocalePrefix,
  withLocalePrefix,
} from "./config";

describe("i18n config helpers", () => {
  it("identifies non-localized paths", () => {
    expect(isNonLocalizedPath("/schema/project-settings")).toBe(true);
    expect(isNonLocalizedPath("/schema/inlang-message-format")).toBe(true);
    expect(isNonLocalizedPath("/relay/e")).toBe(true);
    expect(isNonLocalizedPath("/_serverFn/abc")).toBe(true);
    expect(isNonLocalizedPath("/llms.txt")).toBe(true);
    expect(isNonLocalizedPath("/sitemap.xml")).toBe(true);
    expect(isNonLocalizedPath("/images/home/fink.png")).toBe(true);
    expect(isNonLocalizedPath("/blog/new-website/assets/cover.png")).toBe(true);

    expect(isNonLocalizedPath("/")).toBe(false);
    expect(isNonLocalizedPath("/docs/introduction")).toBe(false);
    expect(isNonLocalizedPath("/en/docs/introduction")).toBe(false);
    expect(isNonLocalizedPath("/zh/blog/inlang-check")).toBe(false);
  });

  it("extracts and prefixes locales consistently", () => {
    expect(extractLocaleFromPathname("/")).toEqual({
      locale: null,
      pathWithoutLocale: "/",
    });
    expect(extractLocaleFromPathname("/en")).toEqual({
      locale: "en",
      pathWithoutLocale: "/",
    });
    expect(extractLocaleFromPathname("/zh/docs/introduction")).toEqual({
      locale: "zh",
      pathWithoutLocale: "/docs/introduction",
    });
    expect(stripLocalePrefix("/zh/c/tools")).toBe("/c/tools");
    expect(withLocalePrefix("/", "en")).toBe("/en");
    expect(withLocalePrefix("/", "zh")).toBe("/zh");
    expect(withLocalePrefix("/docs/introduction", "zh")).toBe(
      "/zh/docs/introduction",
    );
    expect(withLocalePrefix("/en/docs/introduction", "zh")).toBe(
      "/zh/docs/introduction",
    );
  });

  it("resolves regional and cased locale redirects", () => {
    expect(resolveLocaleVariantRedirect("/zh-CN/docs/introduction")).toEqual({
      target: "/zh/docs/introduction",
      status: 307,
    });
    expect(resolveLocaleVariantRedirect("/zh-Hans")).toEqual({
      target: "/zh",
      status: 307,
    });
    expect(resolveLocaleVariantRedirect("/zh-Hans-CN/docs")).toEqual({
      target: "/zh/docs",
      status: 307,
    });
    expect(resolveLocaleVariantRedirect("/es-419/blog")).toEqual({
      target: "/es/blog",
      status: 307,
    });
    expect(resolveLocaleVariantRedirect("/en-US/blog")).toEqual({
      target: "/en/blog",
      status: 307,
    });
    expect(resolveLocaleVariantRedirect("/ZH/docs")).toEqual({
      target: "/zh/docs",
      status: 301,
    });
    expect(resolveLocaleVariantRedirect("/fr-FR/docs")).toEqual({
      target: "/fr/docs",
      status: 307,
    });
    expect(resolveLocaleVariantRedirect("/ja-JP/docs")).toEqual({
      target: "/ja/docs",
      status: 307,
    });
    expect(resolveLocaleVariantRedirect("/de-DE/docs")).toEqual({
      target: "/en/docs",
      status: 301,
    });
    expect(resolveLocaleVariantRedirect("/not-found")).toBeNull();
    expect(resolveLocaleVariantRedirect("/zh/docs")).toBeNull();
    expect(resolveLocaleVariantRedirect("/en")).toBeNull();
    expect(resolveLocaleVariantRedirect("/c/tools")).toBeNull();
  });

  it("builds canonical and hreflang links", () => {
    expect(buildLocalizedLinks("/docs/introduction", "zh")).toEqual([
      {
        rel: "canonical",
        href: "https://inlang.com/zh/docs/introduction",
      },
      {
        rel: "alternate",
        hrefLang: "en",
        href: "https://inlang.com/en/docs/introduction",
      },
      {
        rel: "alternate",
        hrefLang: "es",
        href: "https://inlang.com/es/docs/introduction",
      },
      {
        rel: "alternate",
        hrefLang: "fr",
        href: "https://inlang.com/fr/docs/introduction",
      },
      {
        rel: "alternate",
        hrefLang: "zh",
        href: "https://inlang.com/zh/docs/introduction",
      },
      {
        rel: "alternate",
        hrefLang: "ja",
        href: "https://inlang.com/ja/docs/introduction",
      },
      {
        rel: "alternate",
        hrefLang: "it",
        href: "https://inlang.com/it/docs/introduction",
      },
      {
        rel: "alternate",
        hrefLang: "ru",
        href: "https://inlang.com/ru/docs/introduction",
      },
      {
        rel: "alternate",
        hrefLang: "x-default",
        href: "https://inlang.com/en/docs/introduction",
      },
    ]);
  });

  it("picks best supported locale from Accept-Language", () => {
    expect(pickLocaleFromAcceptLanguage("zh-CN,zh;q=0.9,en;q=0.8")).toBe("zh");
    expect(pickLocaleFromAcceptLanguage("en-US,en;q=0.9,zh;q=0.5")).toBe("en");
    expect(pickLocaleFromAcceptLanguage("fr-FR,fr;q=0.9")).toBe("fr");
    expect(pickLocaleFromAcceptLanguage("es-MX,es;q=0.9")).toBe("es");
    expect(pickLocaleFromAcceptLanguage("ja-JP,ja;q=0.9")).toBe("ja");
    expect(pickLocaleFromAcceptLanguage("it-IT,it;q=0.9")).toBe("it");
    expect(pickLocaleFromAcceptLanguage("ru-RU,ru;q=0.9")).toBe("ru");
    expect(pickLocaleFromAcceptLanguage("de-DE,de;q=0.9")).toBeNull();
    expect(pickLocaleFromAcceptLanguage(null)).toBeNull();
  });
});
