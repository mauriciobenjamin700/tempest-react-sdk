---
description: "Tempest's React/TypeScript SDK: an app foundation (Vite, routing, state, cache, providers), components, hooks, HTTP, auth, forms, real time, offline and ONNX models in the browser."
---

# tempest-react-sdk

Shared React/TypeScript building blocks used across Tempest frontends: an
**application foundation** (Vite + `@` alias, declarative routing, Zustand
state, TanStack Query cache, providers), UI components, hooks, an HTTP client,
an auth store, forms (zod), real-time transports (SSE / WebSocket / Web Push /
Service Worker), theme, i18n, telemetry, feature flags, offline storage, an
error boundary and a curated set of utilities.

The goal is to start every new React frontend with the same opinionated
foundation already in place — no re-configuring Vite, no rewriting the auth
store, no re-inventing the SSE reconnect loop. It ships the **`create-tempest-app`**
CLI that scaffolds a whole wired-up project.

> :material-translate: **Languages / Idiomas** — these docs are bilingual.
> Use the language switcher at the top of the page to toggle between
> **Português (BR)** and **English (US)**.

## Get started in 1 minute

Scaffold a new app already wired with the SDK (the CLI ships inside the package —
create the folder, then scaffold into it with `.`):

```bash
mkdir my-app
cd my-app
npx -p tempest-react-sdk create-tempest-app .
npm install
cp .env.example .env
npm run dev            # http://127.0.0.1:5173
```

`.` is the destination: the **current directory**. It preserves whatever is
already in the folder (`git init`, `README.md`) and takes the project name from
the directory name — which is why it's the recommended mode. `npm create
tempest-app` does **not** exist: the CLI is the SDK's `bin`, so `-p
tempest-react-sdk` is what tells `npx` where to fetch it from. Both modes, and
every piece of the command, are explained in [Scaffold](scaffold.md).

New here? Follow the **[Tutorial — User Guide](tutorial/index.md)**: from
scaffold to a complete app, one concept per page.

!!! tip "Never written CSS? Start one step earlier"

    The tutorial already assumes React, components, hooks and ES modules. If that
    list reads like loose words, the **[Web Fundamentals](basics/index.md)** track
    covers HTML, CSS, browser JavaScript, TypeScript and React in eleven short
    pages — and it is **optional**: if you already know React, go straight to the
    Tutorial.

Already know the SDK and want to know **how to organize the app**? The
**[Software Design](design/index.md)** tab teaches the design: layers, folder
structure, where each kind of state lives, strong typing, hard limits (`.tsx` ≤ 150
lines) and the review checklist.

## Manual install

In an existing Vite + React + TS project:

```bash
npm install tempest-react-sdk
```

Import the CSS once at your app entrypoint:

```ts
import "tempest-react-sdk/styles.css";
```

**`react`**, **`react-dom`** and **`react-router`** (`^7 || ^8`) are peer
dependencies — all three carry React context, and a second copy breaks at
runtime. Everything else — `zustand`, `@tanstack/react-query`, `zod`,
`react-hook-form`, `dexie`, `fflate`, `lucide-react` — is a **direct dependency**,
installed automatically with the SDK and externalized in the bundle (your
bundler tree-shakes what you don't use). Details in
[Architecture](architecture.md).

## What's inside

| Area               | Pages                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Web Fundamentals** | [Start here](basics/index.md) · [HTML](basics/html.md) · [Forms](basics/html-forms.md) · [CSS](basics/css.md) · [Layout](basics/css-layout.md) · [Custom properties](basics/css-variables.md) · [JavaScript](basics/js.md) · [Async](basics/js-async.md) · [Modules](basics/js-modules.md) · [TypeScript](basics/typescript.md) · [React](basics/react.md) |
| **Tutorial**       | [Start here](tutorial/index.md) · [Routing](tutorial/routing.md) · [State](tutorial/state.md) · [Data fetching](tutorial/data-fetching.md) · [Forms](tutorial/forms.md) · [Auth flow](tutorial/auth-flow.md)                                                                                                                                                                                     |
| **App foundation** | [Scaffold](scaffold.md), [Vite & alias](vite-config.md), [Routing](routing.md), [State (Zustand)](state.md), [Providers](app-providers.md)                                                                                                                                                                                                                                                       |
| **Software Design** | [Map](design/index.md) — [Layers](design/architecture.md), [Folders](design/folders.md), [Data flow](design/data-flow.md), [State](design/state.md), [Components](design/components.md), [Limits](design/limits.md), [Typing](design/typing.md), [Testing](design/testing.md), [Anti-patterns](design/anti-patterns.md), [Checklist](design/checklist.md) |
| **Guide**          | [Architecture](architecture.md), [Gallery (demo)](gallery.md)                                                                                                                                                                                                                                                                                                                                    |
| **Components**     | [Catalogue](components.md) — [Data entry](components/inputs.md), [Actions](components/actions.md), [Navigation](components/navigation.md), [Overlay](components/overlay.md), [Layout](components/layout.md), [Data](components/data.md), [Feedback](components/feedback.md), [Identity](components/identity.md), [Utility](components/utility.md), [Overlays & advanced](components/advanced.md) |
| **Hooks**          | [Utility hooks](hooks.md)                                                                                                                                                                                                                                                                                                                                                                        |
| **Integrations**   | [HTTP](http.md), [Auth](auth.md), [Query](query.md), [SSE](sse.md), [WebSocket](websocket.md), [Web Push](push.md), [Offline](offline.md), [Web Share](share.md), [Audio](audio.md)                                                                                                                                                                                                              |
| **Forms**          | [Forms (zod)](forms.md), [Forms BR](forms-br.md)                                                                                                                                                                                                                                                                                                                                                 |
| **Style & Theme**  | [Styles & Design Tokens](styles.md), [Theme](theme.md), [i18n](i18n.md)                                                                                                                                                                                                                                                                                                                          |
| **Observability**  | [Telemetry](telemetry.md), [Feature Flags](feature-flags.md), [Logger](logger.md), [Error Boundary](error-boundary.md)                                                                                                                                                                                                                                                                           |
| **Recipes**        | [Recipes](recipes/index.md), [Utilities](utilities.md)                                                                                                                                                                                                                                                                                                                                               |
| **Project**        | [Testing helpers](testing.md), [Release pipeline](release.md)                                                                                                                                                                                                                                                                                                                                    |

## Quickstart (manual)

Mount the app root with `<AppProviders>` (error boundary + Query + theme + i18n
in one block) and `<AppRouter>` (declarative routes):

```tsx
import { AppProviders, AppRouter, defineRoutes } from "tempest-react-sdk";
import "tempest-react-sdk/styles.css";

const routes = defineRoutes([{ path: "/", element: <h1>Hello 👋</h1> }]);

export function App() {
  return (
    <AppProviders errorBoundary={{ fallback: <p>Something went wrong.</p> }}>
      <AppRouter routes={routes} fallback={<p>Loading…</p>} />
    </AppProviders>
  );
}
```

## Repository & npm

- **npm:** <https://www.npmjs.com/package/tempest-react-sdk>
- **GitHub:** <https://github.com/mauriciobenjamin700/tempest-react-sdk>
- **For LLMs:** [llms.txt](llms.txt) (curated index, also shipped in npm at `tempest-react-sdk/llms.txt`) · [llms-full.txt](llms-full.txt) (full docs)

> The repo README is the npm/GitHub landing page. These docs are the navigable,
> per-module source of truth.
