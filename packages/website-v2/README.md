# Deployment

Cloudflare Workers hosts `inlang.com` (`inlang-website`) and the permanent
`www.inlang.com` redirect (`inlang-www-redirect`). Both custom domains are
configured in the corresponding Wrangler files. The redirect preserves paths
and query strings and does not depend on Render.

Build from the repository root with Node.js 22+ and pnpm 10.23.0:

```sh
pnpm install --frozen-lockfile
pnpm --filter @inlang/website-v2... build
pnpm --filter @inlang/website-v2 run deploy
pnpm --filter @inlang/website-v2 run deploy:redirect
```

Cloudflare Builds is connected to `generaltranslation/inlang`, with the working directory
`/packages/website-v2`. Production builds use
`pnpm --filter @inlang/website-v2... build`; the deployment command is `npx wrangler deploy`. Deploy the redirect Worker
separately using `deploy:redirect`; Cloudflare Builds forces its configured Worker
name, so its website trigger must only deploy the website. Non-production branches use
`npx wrangler versions upload` and do not change production domains.

The worker runs before the static assets except `/assets`, `/favicon` and `/images`
(`run_worker_first`), so it can send bots' page requests to PostHog as `$http_log` events.

`INLANG_WEBSITE_GITHUB_TOKEN` is an optional **build-time** credential for GitHub
repository metrics. Unauthenticated requests still work but have lower rate
limits. It is unrelated to visitor analytics and is not a runtime secret.
Analytics go to General Translation's "Cloud" PostHog project through the
`/relay` proxy (`src/analytics.ts`), using cookie consent shared across
`.inlang.com` (`src/cookies.ts`, `src/components/CookieBanner.tsx`). Session
recording and Google Analytics are gated on cookie consent.

## Localization (Build-Time)

`inlang.com` uses **Paraglide JS** (`@inlang/paraglide-js`) for typed UI
messages and always-prefixed locale routing (`/en/...`, `/zh/...`), paired with
the **General Translation CLI** (`gt` + `@generaltranslation/paraglide-js`) to
translate UI messages (`messages/en.json`), docs (`../../docs/*.md`,
`table_of_contents.json`), and blog posts (`../../blog/**/*.md`) at build time.

- **Source of truth**: English UI strings live in `messages/en.json`; English
  docs and blog Markdown stay in `../../docs/` and `../../blog/`.
- **Build-time only**: Generated translations (`messages/zh.json`,
  `messages/*.metadata.json`, `content-i18n/`, `src/paraglide/`, `gt-lock.json`) are
  gitignored and produced during `pnpm build` by `scripts/translate.mjs`.
- **Cloudflare Builds credential**: Set `GT_API_KEY` as a build-time secret in
  Cloudflare Builds (project ID `prj_vkpo7i4quxoxvi30168eveiv` is configured in
  `gt.config.json`). When `GT_API_KEY` is unset (e.g. local development or fork
  PRs), the build skips `gt translate` and localized routes fall back to
  English.
- **Adding a locale**: Add the locale code to `project.inlang/settings.json`,
  `gt.config.json`, `src/i18n/config.ts`, and `scripts/remove-redirected-pages.mjs`.

Welcome to your new TanStack app!

# Getting Started

To run this application:

```bash
pnpm install
pnpm start
```

# Building For Production

To build this application for production:

```bash
pnpm build
```

## Testing

This project uses [Vitest](https://vitest.dev/) for testing. You can run the tests with:

```bash
pnpm test
```

## Styling

This project uses [Tailwind CSS](https://tailwindcss.com/) for styling.

## Routing

This project uses [TanStack Router](https://tanstack.com/router). The initial setup is a file based router. Which means that the routes are managed as files in `src/routes`.

### Adding A Route

To add a new route to your application just add another a new file in the `./src/routes` directory.

TanStack will automatically generate the content of the route file for you.

Now that you have two routes you can use a `Link` component to navigate between them.

### Adding Links

To use SPA (Single Page Application) navigation you will need to import the `Link` component from `@tanstack/react-router`.

```tsx
import { Link } from "@tanstack/react-router";
```

Then anywhere in your JSX you can use it like so:

```tsx
<Link to="/about">About</Link>
```

This will create a link that will navigate to the `/about` route.

More information on the `Link` component can be found in the [Link documentation](https://tanstack.com/router/v1/docs/framework/react/api/router/linkComponent).

### Using A Layout

In the File Based Routing setup the layout is located in `src/routes/__root.tsx`. Anything you add to the root route will appear in all the routes. The route content will appear in the JSX where you use the `<Outlet />` component.

Here is an example layout that includes a header:

```tsx
import { Outlet, createRootRoute } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";

import { Link } from "@tanstack/react-router";

export const Route = createRootRoute({
  component: () => (
    <>
      <header>
        <nav>
          <Link to="/">Home</Link>
          <Link to="/about">About</Link>
        </nav>
      </header>
      <Outlet />
      <TanStackRouterDevtools />
    </>
  ),
});
```

The `<TanStackRouterDevtools />` component is not required so you can remove it if you don't want it in your layout.

More information on layouts can be found in the [Layouts documentation](https://tanstack.com/router/latest/docs/framework/react/guide/routing-concepts#layouts).

## Data Fetching

There are multiple ways to fetch data in your application. You can use TanStack Query to fetch data from a server. But you can also use the `loader` functionality built into TanStack Router to load the data for a route before it's rendered.

For example:

```tsx
const peopleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/people",
  loader: async () => {
    const response = await fetch("https://swapi.dev/api/people");
    return response.json() as Promise<{
      results: {
        name: string;
      }[];
    }>;
  },
  component: () => {
    const data = peopleRoute.useLoaderData();
    return (
      <ul>
        {data.results.map((person) => (
          <li key={person.name}>{person.name}</li>
        ))}
      </ul>
    );
  },
});
```

Loaders simplify your data fetching logic dramatically. Check out more information in the [Loader documentation](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading#loader-parameters).

### React-Query

React-Query is an excellent addition or alternative to route loading and integrating it into you application is a breeze.

First add your dependencies:

```bash
pnpm add @tanstack/react-query @tanstack/react-query-devtools
```

Next we'll need to create a query client and provider. We recommend putting those in `main.tsx`.

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// ...

const queryClient = new QueryClient();

// ...

if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement);

  root.render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}
```

You can also add TanStack Query Devtools to the root route (optional).

```tsx
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";

const rootRoute = createRootRoute({
  component: () => (
    <>
      <Outlet />
      <ReactQueryDevtools buttonPosition="top-right" />
      <TanStackRouterDevtools />
    </>
  ),
});
```

Now you can use `useQuery` to fetch your data.

```tsx
import { useQuery } from "@tanstack/react-query";

import "./App.css";

function App() {
  const { data } = useQuery({
    queryKey: ["people"],
    queryFn: () =>
      fetch("https://swapi.dev/api/people")
        .then((res) => res.json())
        .then((data) => data.results as { name: string }[]),
    initialData: [],
  });

  return (
    <div>
      <ul>
        {data.map((person) => (
          <li key={person.name}>{person.name}</li>
        ))}
      </ul>
    </div>
  );
}

export default App;
```

You can find out everything you need to know on how to use React-Query in the [React-Query documentation](https://tanstack.com/query/latest/docs/framework/react/overview).

## State Management

Another common requirement for React applications is state management. There are many options for state management in React. TanStack Store provides a great starting point for your project.

First you need to add TanStack Store as a dependency:

```bash
pnpm add @tanstack/store
```

Now let's create a simple counter in the `src/App.tsx` file as a demonstration.

```tsx
import { useStore } from "@tanstack/react-store";
import { Store } from "@tanstack/store";
import "./App.css";

const countStore = new Store(0);

function App() {
  const count = useStore(countStore);
  return (
    <div>
      <button onClick={() => countStore.setState((n) => n + 1)}>
        Increment - {count}
      </button>
    </div>
  );
}

export default App;
```

One of the many nice features of TanStack Store is the ability to derive state from other state. That derived state will update when the base state updates.

Let's check this out by doubling the count using derived state.

```tsx
import { useStore } from "@tanstack/react-store";
import { Store, Derived } from "@tanstack/store";
import "./App.css";

const countStore = new Store(0);

const doubledStore = new Derived({
  fn: () => countStore.state * 2,
  deps: [countStore],
});
doubledStore.mount();

function App() {
  const count = useStore(countStore);
  const doubledCount = useStore(doubledStore);

  return (
    <div>
      <button onClick={() => countStore.setState((n) => n + 1)}>
        Increment - {count}
      </button>
      <div>Doubled - {doubledCount}</div>
    </div>
  );
}

export default App;
```

We use the `Derived` class to create a new store that is derived from another store. The `Derived` class has a `mount` method that will start the derived store updating.

Once we've created the derived store we can use it in the `App` component just like we would any other store using the `useStore` hook.

You can find out everything you need to know on how to use TanStack Store in the [TanStack Store documentation](https://tanstack.com/store/latest).

# Demo files

Files prefixed with `demo` can be safely deleted. They are there to provide a starting point for you to play around with the features you've installed.

# Learn More

You can learn more about all of the offerings from TanStack in the [TanStack documentation](https://tanstack.com).
