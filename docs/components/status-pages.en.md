# Status pages

Every app has the same four screens nobody wants to design: the route that does
not exist, the error that took the screen down, the old version that has to
update, and the API down for maintenance. Each project ends up hand-writing its
own — and each comes out slightly different, with no `<h1>`, no landmark, and the
error stack leaking in production.

This page shows the four ready-made pages and the shell they share:

- **`NotFoundPage`** — the router's `*` route.
- **`ErrorPage`** — the `ErrorBoundary`'s `fallback`.
- **`ForceUpdatePage`** — "update to continue", with the **`compareVersions`**
  helper.
- **`MaintenancePage`** — "we're under maintenance", with an expected return.
- **`StatusPage`** — the layout of all four, for your own status screen.

The four have **the same names, props and default texts** as
`tempest-react-native-sdk`. Where the web differs (router, service worker,
external link), the difference is written in the page's section. 🚀

!!! info "Default texts in PT-BR and EN"
    With no `I18nProvider`, texts render in PT-BR. Under an `en`/`en-*` provider
    they render in English. For another language, translate the
    `tempest.notFound.*`, `tempest.errorPage.*`, `tempest.forceUpdate.*` and
    `tempest.maintenance.*` keys in your catalog — or pass the text props
    (`title`, `homeLabel`, …).

## First step: the route that does not exist

Put `NotFoundPage` on the `*` route and you're done:

```tsx
import { AppRouter, NotFoundPage, defineRoutes } from "tempest-react-sdk";

function Home() {
    return <h1>Home</h1>;
}

const routes = defineRoutes([
    { path: "/", element: <Home /> },
    { path: "*", element: <NotFoundPage showPath /> },
]);

export function App() {
    return <AppRouter routes={routes} />;
}
```

Piece by piece:

- The page is the screen's `<main>`, with the title as `<h1>`. Inside `AppShell`,
  whose content area already is the `<main>`, it becomes a `<div>` on its own.
- **"Back to home"** is a real link (`<a href="/">`). A plain click navigates
  through the router, **without reloading the page**, and **replaces** the
  broken entry in the history — the browser's back button does not land on the
  404 again. Middle click and Ctrl+click still open a new tab.
- **"Go back"** shows only when the router has an in-app entry to return to.
  Someone who reached the 404 from an external link does not get a button that
  would leave the app.
- **`showPath`** shows the requested address, for the user to send to support.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `title` | `ReactNode` | "Página não encontrada" | Title (`<h1>`). |
| `description` | `ReactNode` | "O endereço solicitado não existe ou foi movido." | Sentence under the title. |
| `icon` | `ReactNode` | crossed-out magnifier | `null` hides it. |
| `homeHref` | `string` | `"/"` | "Back to home" destination. Goes through `safeLinkUrl`. |
| `homeLabel` / `backLabel` | `string` | "Voltar ao início" / "Voltar" | Labels. |
| `showPath` | `boolean` | `false` | Shows the requested path. |
| `path` | `string` | `location.pathname` | Path shown. |
| `onGoHome` / `onGoBack` | `() => void` | — | Replace the default navigation. |
| `showBack` | `boolean` | `true` | `false` never shows "Go back". |
| `as` | `"main" \| "div"` | `"main"` (`"div"` in `AppShell`) | Root element. |
| `headingLevel` | `1`–`6` | `1` | Title level. |

!!! note "Outside a router"
    The page works without a router too: home becomes a plain link, "Go back"
    calls `history.back()` and the path comes from `window.location`.

## `ErrorPage` — the `ErrorBoundary` fallback

<!-- gallery:status-pages -->
[![Telas de estado in the gallery](../assets/gallery/status-pages.webp)](../gallery.md)

*Section `status-pages` of the [gallery](../gallery.md) — run it locally to interact.*
<!-- /gallery -->

Pass the page straight to `fallback`:

```tsx
import { ErrorBoundary, ErrorPage } from "tempest-react-sdk";

function Dashboard() {
    return <h1>Dashboard</h1>;
}

export function App() {
    return (
        <ErrorBoundary fallback={ErrorPage}>
            <Dashboard />
        </ErrorBoundary>
    );
}
```

The `ErrorBoundary` hands `{ error, reset }`, and "Try again" calls `reset`. To
configure it, use the function form:

```tsx
import { ErrorBoundary, ErrorPage } from "tempest-react-sdk";

function Dashboard() {
    return <h1>Dashboard</h1>;
}

export function App() {
    return (
        <ErrorBoundary
            fallback={(props) => <ErrorPage {...props} homeHref="/" showDetails={import.meta.env.DEV} />}
        >
            <Dashboard />
        </ErrorBoundary>
    );
}
```

- The content is announced with **`role="alert"`**: the screen reader speaks the
  error without moving focus.
- **Technical details** (name, message and stack, with a "Copy details" button)
  only show with **`showDetails`** — off by default, because a stack and a
  backend message can carry data the user should not see. Turn it on in
  development or in an internal panel.
- **HTTP error:** when `error` is one of the SDK's API errors (`TempestApiError`,
  or any object with `status` and `detail` — what `isApiError` recognises), the
  page shows `HTTP 503` in a pill and switches the text: **503** says "Service
  unavailable", **any other 5xx** says "Server error". Status `0` (the request
  never landed) does not become "HTTP 0". The `status` prop wins over the error's.

```tsx
import { ErrorPage, TempestApiError } from "tempest-react-sdk";

export function Unavailable() {
    return (
        <ErrorPage
            error={new TempestApiError({ status: 503, detail: "Service Unavailable" })}
            onRetry={() => window.location.reload()}
        />
    );
}
```

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `error` | `Error \| null` | — | The caught error. Read for the status and the details. |
| `reset` | `() => void` | — | The boundary's `reset`. |
| `onRetry` | `() => void` | `reset` | Wins over `reset`. With neither, no button. |
| `onGoHome` | `() => void` | — | "Back to home" as a button. |
| `homeHref` | `string` | — | "Back to home" as a plain link (web only). |
| `title` / `description` | `ReactNode` | by status | Texts. |
| `icon` | `ReactNode` | warning triangle | `null` hides it. |
| `status` | `number` | `error.status` | HTTP status shown. |
| `showDetails` | `boolean` | `false` | Shows name, message and stack. |
| `retryLabel` / `homeLabel` | `string` | "Tentar de novo" / "Voltar ao início" | Labels. |
| `copyLabel` / `copiedLabel` | `string` | "Copiar detalhes" / "Copiado!" | Copy labels. |
| `as` / `headingLevel` | | `"main"` / `1` | As in `NotFoundPage`. |

??? info "Technical details: why `fallback={ErrorPage}` works"
    The `ErrorBoundary` does not render a function `fallback` as a component: it
    **calls** it (`fallback({ error, reset })`) inside its own `render`. A
    component with a hook passed that way breaks with "Invalid hook call" —
    measured with a `useState` component, and a test pins it. `ErrorPage` is a
    **hook-free** function that returns the page's element; the hooks live in
    that element. If you write your own fallback with a hook, use the
    `fallback={(props) => <MyFallback {...props} />}` form.

!!! warning "In `AppProviders`, the boundary sits outside the `I18nProvider`"
    `AppProviders`' `errorBoundary` is the **outermost** layer, above i18n. There
    `ErrorPage` does not see the provider and speaks pt-BR. In an app in another
    language, pass the texts (`title`, `description`, `retryLabel`, …) or mount an
    `ErrorBoundary` of your own inside the `I18nProvider`.

!!! note "`homeHref` is a plain link, not a router one"
    On purpose: the `ErrorBoundary` usually sits **above** the router, and after a
    crash a full page load is what throws the broken tree away.

## `ForceUpdatePage` and `compareVersions`

The backend says which version is the minimum; the app compares it with its own
and, if it is too old, shows the page instead of the app:

```tsx
import { ForceUpdatePage, compareVersions, useServiceWorkerUpdate } from "tempest-react-sdk";

const APP_VERSION = "1.4.2";

function Shop() {
    return <h1>Shop</h1>;
}

export function App({ minimumVersion }: { minimumVersion: string }) {
    const { updateAvailable, applyUpdate } = useServiceWorkerUpdate({ url: "/sw.js" });

    if (compareVersions(APP_VERSION, minimumVersion) < 0) {
        return (
            <ForceUpdatePage
                currentVersion={APP_VERSION}
                minimumVersion={minimumVersion}
                onUpdate={updateAvailable ? applyUpdate : undefined}
            />
        );
    }
    return <Shop />;
}
```

- **"Update"** reloads the page by default. With a service worker, pass the
  `applyUpdate` from `useServiceWorkerUpdate` **only while `updateAvailable`**:
  with no new worker waiting, `applyUpdate` does nothing, and the button would be
  dead. While the `onUpdate` promise runs, the button shows the spinner; if it
  rejects, `onError` receives the error.
- **Blocking by default.** With `dismissible` and `onDismiss`, "Not now" shows,
  for a prompt that can be postponed.
- **`currentVersion` and `minimumVersion`** show in a pill ("Atual: 1.4.2 ·
  Mínima: 2.0.0").

`compareVersions(current, minimum)` returns `-1` (older), `0` (equal) or `1`
(newer):

| Call | Result | Rule |
| --- | --- | --- |
| `compareVersions("1.2", "1.2.0")` | `0` | a missing segment counts as `0` |
| `compareVersions("1.10.0", "1.9.9")` | `1` | compares numbers, not text |
| `compareVersions("v2.0.0", "2.0.0")` | `0` | leading `v` and whitespace are ignored |
| `compareVersions("2.0.0-beta.1", "2.0.0")` | `0` | a `-…`/`+…` suffix is ignored |
| `compareVersions("", "0.0.1")` | `-1` | empty and non-numeric segments count as `0` |

!!! warning "A pre-release equals the final version"
    In strict semver, `2.0.0-beta.1` comes **before** `2.0.0`. Here the two are
    equal, exactly as in the native SDK: the same backend `minimumVersion` gates
    web and app the same way, and a beta of the required version is not forced to
    update.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `title` / `description` / `icon` | | "Atualização necessária" / … / download | Texts and icon. |
| `currentVersion` / `minimumVersion` | `string` | — | Versions shown. |
| `onUpdate` | `() => void \| Promise<void>` | `location.reload()` | The update. |
| `onError` | `(error: unknown) => void` | — | `onUpdate` failed. |
| `dismissible` / `onDismiss` | `boolean` / `() => void` | `false` | The "Not now". |
| `updateLabel` / `dismissLabel` | `string` | "Atualizar" / "Agora não" | Labels. |
| `as` / `headingLevel` | | `"main"` / `1` | As in `NotFoundPage`. |

## `MaintenancePage`

```tsx
import { MaintenancePage } from "tempest-react-sdk";

export function Maintenance({ retryAt, recheck }: { retryAt: Date; recheck: () => void }) {
    return <MaintenancePage until={retryAt} onRetry={recheck} statusUrl="https://status.example.com" />;
}
```

- **`until`** becomes "Previsão de retorno: 21/12/2026, 18:30" — formatted in the
  `I18nProvider`'s locale (short date and time), or in pt-BR with no provider. An
  invalid date hides the line.
- **`onRetry`** is "Try again": re-check the API.
- **`statusUrl`** becomes a "View service status" link that opens in a new tab
  (`rel="noopener noreferrer"`). Goes through `safeLinkUrl`.

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `title` / `description` / `icon` | | "Em manutenção" / … / wrench | Texts and icon. |
| `until` | `Date \| string` | — | Expected return. |
| `onRetry` / `retryLabel` | `() => void` / `string` | — / "Tentar de novo" | Retry. |
| `statusUrl` / `statusLabel` | `string` | — / "Ver status do serviço" | Status page. |
| `as` / `headingLevel` | | `"main"` / `1` | As in `NotFoundPage`. |

## `StatusPage` — the shell

The four pages are `StatusPage` with ready-made texts. Use it for your own status
screen, and it gets the same look:

```tsx
import { Button, StatusPage } from "tempest-react-sdk";
import { CloudOff } from "lucide-react";

export function Offline({ retry }: { retry: () => void }) {
    return (
        <StatusPage
            icon={<CloudOff />}
            tone="warning"
            title="No connection"
            description="Check your internet and try again."
            actions={<Button onClick={retry}>Try again</Button>}
        />
    );
}
```

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `title` | `ReactNode` | — | Title (required). |
| `description` | `ReactNode` | — | Sentence under the title. |
| `icon` | `ReactNode` | — | In the bubble above the title. |
| `tone` | `"neutral" \| "danger" \| "warning"` | `"neutral"` | Bubble color. |
| `meta` | `ReactNode` | — | Pill under the description (path, status, versions). |
| `actions` | `ReactNode` | — | Buttons, in a row; stacked up to 480 px. |
| `alert` | `boolean` | `false` | `role="alert"` on the column (the root stays `<main>`). |
| `children` | `ReactNode` | — | Extra content under the actions. |
| `as` / `headingLevel` | | `"main"` / `1` | As in `NotFoundPage`. |

!!! tip "Why not `EmptyState`?"
    `EmptyState`'s title is an `<h4>`, right for a block inside a screen. A page
    that **is** the screen needs the `<h1>`.

## Differences from the native SDK

| Page | Native | Web |
| --- | --- | --- |
| `NotFoundPage` | Expo Router's `router.replace` / `router.back` | `react-router` `<a>` link with `replace`; `navigate(-1)`; works without a router |
| `ErrorPage` | `onGoHome` | `onGoHome` **or** `homeHref` (plain link) |
| `ForceUpdatePage` | `storeUrl` (store), `preferOta` (`expo-updates`), version from `expo-application` | no store: `location.reload()` or the service worker's `applyUpdate`; `currentVersion` comes from the app |
| `MaintenancePage` | `Linking.openURL` + `onError`; date always in pt-BR | new-tab link, no `onError`; date in the provider's locale |
| all | `style` | `className`, `style`, `as`, `headingLevel` and HTML attributes |

## Recap

- `NotFoundPage` on the `*` route: `<h1>`, `<main>`, home without a reload, "Go
  back" only when there is somewhere to go.
- `fallback={ErrorPage}` works; details only with `showDetails`; 503 and 5xx have
  their own text.
- `compareVersions` decides when to show `ForceUpdatePage`; wire `applyUpdate`
  only with `updateAvailable`.
- `MaintenancePage` formats `until` through i18n and links the status page.
- `StatusPage` is the shell, for your own screens. ✅
