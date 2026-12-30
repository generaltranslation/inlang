import {
  HeadContent,
  Link,
  Scripts,
  createRootRoute,
  useRouter,
} from "@tanstack/react-router";
import React from "react";
import interFont from "inter-ui/variable/InterVariable.woff2?url";
import appCss from "../styles.css?url";
import Header from "../components/Header";
import Footer from "../components/Footer";
import CookieBanner from "../components/CookieBanner";
import { initAnalytics } from "../analytics";
import {
  COOKIE_CONSENT_EVENT,
  cookieConsentGiven,
  type CookieConsent,
} from "../cookies";
import { getLocale, getTextDirection } from "../paraglide/runtime";
import { m } from "../paraglide/messages";

const GA_MEASUREMENT_ID = "G-5H3SDF7TVZ";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "inlang" },
      { name: "theme-color", content: "#ffffff" },
      { name: "robots", content: "index, follow" },
    ],
    links: [
      {
        rel: "preload",
        href: interFont,
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      { rel: "stylesheet", href: appCss },
      {
        rel: "apple-touch-icon",
        sizes: "180x180",
        href: "/favicon/apple-touch-icon.png",
      },
      {
        rel: "icon",
        type: "image/png",
        sizes: "32x32",
        href: "/favicon/favicon-32x32.png",
      },
      {
        rel: "icon",
        type: "image/png",
        sizes: "16x16",
        href: "/favicon/favicon-16x16.png",
      },
      { rel: "manifest", href: "/favicon/site.webmanifest" },
      {
        rel: "mask-icon",
        href: "/favicon/safari-pinned-tab.svg",
        color: "#c8400c",
      },
    ],
    scripts: [],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFoundPage,
});

function GoogleAnalytics() {
  const router = useRouter();
  const [consented, setConsented] = React.useState(false);

  React.useEffect(() => {
    const syncConsent = () => setConsented(cookieConsentGiven() === "yes");
    syncConsent();

    const onConsentChange = (event: Event) => {
      const detail = (event as CustomEvent<CookieConsent>).detail;
      setConsented(detail === "yes");
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") syncConsent();
    };
    window.addEventListener(COOKIE_CONSENT_EVENT, onConsentChange);
    window.addEventListener("focus", syncConsent);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(COOKIE_CONSENT_EVENT, onConsentChange);
      window.removeEventListener("focus", syncConsent);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  React.useEffect(() => {
    if (!import.meta.env.PROD) return;

    const disableKey = `ga-disable-${GA_MEASUREMENT_ID}`;
    const win = window as unknown as Record<string, unknown>;
    win[disableKey] = !consented;

    const existingGtag = win.gtag as ((...args: unknown[]) => void) | undefined;
    if (!consented) {
      existingGtag?.("consent", "update", { analytics_storage: "denied" });
      return;
    }

    if (!win.__gaInitialized) {
      win.__gaInitialized = true;

      const dataLayer = (win.dataLayer as unknown[]) || [];
      win.dataLayer = dataLayer;
      function gtag() {
        // gtag.js requires the Arguments object rather than a plain Array.
        // eslint-disable-next-line prefer-rest-params
        dataLayer.push(arguments);
      }
      win.gtag = gtag as (...args: unknown[]) => void;

      const script = document.createElement("script");
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
      document.head.appendChild(script);

      const pushGtag = win.gtag as (...args: unknown[]) => void;
      pushGtag("js", new Date());
      pushGtag("config", GA_MEASUREMENT_ID);
    } else {
      existingGtag?.("consent", "update", { analytics_storage: "granted" });
      existingGtag?.("config", GA_MEASUREMENT_ID, {
        page_location: window.location.href,
        page_path: `${window.location.pathname}${window.location.search}${window.location.hash}`,
        page_title: document.title,
      });
    }

    const sendPageView = (location: {
      href: string;
      pathname: string;
      search: string;
      hash: string;
    }) => {
      const gtag = win.gtag as ((...args: unknown[]) => void) | undefined;
      if (!gtag || win[disableKey]) return;
      const pageLocation = new URL(location.href, window.location.origin).href;
      gtag("config", GA_MEASUREMENT_ID, {
        page_location: pageLocation,
        page_path: `${location.pathname}${location.search}${location.hash}`,
        page_title: document.title,
      });
    };

    const unsubscribe = router.history.subscribe(({ location }) => {
      sendPageView(location);
    });

    return () => {
      unsubscribe();
    };
  }, [consented, router]);

  return null;
}

function RootDocument({ children }: { children: React.ReactNode }) {
  React.useEffect(() => {
    initAnalytics().catch((error) =>
      console.error("Analytics failed to load", error),
    );
  }, []);

  return (
    <html lang={getLocale()} dir={getTextDirection()}>
      <head>
        <HeadContent />
      </head>
      <body className="flex min-h-screen flex-col">
        <GoogleAnalytics />
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
        <CookieBanner />
        <Scripts />
      </body>
    </html>
  );
}

function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-6">
      <div className="text-center">
        <p className="text-6xl font-semibold tracking-tight text-slate-900">
          404
        </p>
        <p className="mt-3 text-xl text-slate-600">{m.not_found_short()}</p>
        <Link
          className="mt-4 inline-block text-sm font-medium text-[#3451b2] transition-colors hover:text-[#3a5ccc]"
          to="/"
        >
          &lt;- {m.not_found_back_home()}
        </Link>
      </div>
    </div>
  );
}
