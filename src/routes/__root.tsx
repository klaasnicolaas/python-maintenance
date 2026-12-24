import {
  ClientOnly,
  createRootRoute,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { Suspense } from "react";
import { App } from "../../ui/dashboard";
import css from "../../ui/theme.css?url";
import { params } from "../search";
export const Route = createRootRoute({
  validateSearch: params,
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width,initial-scale=1,viewport-fit=cover",
      },
      { title: "PyFleet · Python maintenance" },
    ],
    links: [
      {
        rel: "preload",
        as: "fetch",
        href: `${import.meta.env.BASE_URL}data.json`,
        crossOrigin: "anonymous",
      },
      { rel: "stylesheet", href: css },
      {
        rel: "icon",
        type: "image/svg+xml",
        href: `${import.meta.env.BASE_URL}favicon.svg`,
      },
    ],
  }),
  shellComponent: ({ children }) => (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body className="flex min-h-dvh flex-col">
        {children}
        <Scripts />
      </body>
    </html>
  ),
  component: () => (
    <Suspense fallback={<p role="status">Loading PyFleet…</p>}>
      <ClientOnly>
        <App />
      </ClientOnly>
    </Suspense>
  ),
  errorComponent: () => (
    <main>
      <h1>Dashboard unavailable</h1>
      <p>Could not load the package snapshot.</p>
      <button type="button" onClick={() => location.reload()}>
        Retry
      </button>
    </main>
  ),
});
