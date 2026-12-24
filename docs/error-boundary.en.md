# Error Boundary

`ErrorBoundary` catches errors thrown during the render of any descendant and shows a fallback instead of a blank screen. `useErrorHandler` extends that to asynchronous errors, which React does not catch on its own.

!!! info "Why this matters"
    Without a boundary, a render error in any component unmounts the whole tree — the user sees a blank page. A boundary isolates the failure: the broken branch turns into a friendly fallback (with a retry button) and the rest of the app stays up.

## Typical usage

`fallback` accepts a static node or a render-prop receiving `{ error, reset }`. The render-prop is the recommended path — you show the message and offer a retry button that clears the boundary:

```tsx
import { useEffect } from "react";
import { ErrorBoundary, ErrorState } from "tempest-react-sdk";
import { useLocation } from "react-router";

export function Shell({ children }: { children: React.ReactNode }) {
  const location = useLocation();

  return (
    <ErrorBoundary
      resetKeys={[location.pathname]}
      onError={(error, info) => reportToSentry(error, info)}
      fallback={({ error, reset }) => (
        <ErrorState title="Something went wrong" description={error.message} onRetry={reset} />
      )}
    >
      {children}
    </ErrorBoundary>
  );
}

declare function reportToSentry(error: Error, info: React.ErrorInfo): void;
```

The three props that matter:

- `fallback`: a static node **or** `({ error, reset }) => ReactNode`. `error` is the captured `Error`; `reset()` clears the state and re-renders the children.
- `onError(error, info)`: called from `componentDidCatch`. Forward it to your tracker (Sentry, Datadog, console). `info.componentStack` shows where it blew up.
- `resetKeys`: an array watched with `Object.is` equality. When **any** value changes, the boundary resets itself.

!!! tip "A ready-made error page: `fallback={ErrorPage}`"
    [`ErrorPage`](./components/status-pages.md#errorpage-the-errorboundary-fallback) is a full-screen error page that takes `{ error, reset }` directly. The render-prop is **called**, not rendered as a component: a fallback of your own with a hook needs the `fallback={(props) => <MyFallback {...props} />}` form, or it breaks with "Invalid hook call".

!!! tip "`resetKeys` clears the error on navigation"
    By passing `resetKeys={[location.pathname]}`, the boundary recovers automatically when the user changes route — without it, the fallback would stay stuck on screen until a manual `reset()`.

## Asynchronous errors

Boundaries only catch errors thrown **during render**. Failures in callbacks, timers, websockets or promises happen outside render, so React never sees them. `useErrorHandler` fixes this: it re-throws the error inside a `setState`, forcing a render pass that the boundary above intercepts.

```tsx
import { useEffect } from "react";
import { useErrorHandler } from "tempest-react-sdk";

export function LiveFeed({ socket }: { socket: WebSocket }) {
  const throwError = useErrorHandler();

  useEffect(() => {
    const onError = (event: Event) => throwError(event);
    socket.addEventListener("error", onError);
    return () => socket.removeEventListener("error", onError);
  }, [socket, throwError]);

  return <Feed />;
}
```

!!! note "Accepts any value"
    `throwError` takes `unknown` and normalizes it to `Error`: if you pass something that is not an `Error` (a string, an object), it wraps it in `new Error(String(value))` before propagating.

!!! check "An abort does not take the screen down"
    An `AbortError`, a `SessionSupersededError` or a `ResumableUploadSupersededError` passed to `throwError` is **dropped**, not propagated (#895): a request the person called off, or one that belonged to a session that already ended, is not a crash, and escalating it would replace the screen with the boundary's fallback. The rule is [`isAbortLikeError`](./http.md#an-abort-is-not-an-error-isabortlikeerror)'s.

## A hook outside its provider: `MissingProviderError`

Every SDK hook that needs a provider (`useTheme`, `useI18n`, `useToast`, `useModals`, `useDataProvider`, `useFeatureFlag`, `useFlagValue`) throws `MissingProviderError` when called outside it, and `ToggleGroupItem` does the same outside a `ToggleGroup`. The message is the one it always was; the `hook` and `provider` fields say what is missing without parsing text:

```tsx
import type { ReactNode } from "react";
import { ErrorBoundary, MissingProviderError, useTelemetry } from "tempest-react-sdk";

export function Shell({ children }: { children: ReactNode }) {
  const telemetry = useTelemetry();

  return (
    <ErrorBoundary
      fallback={<p>Something went wrong.</p>}
      onError={(error) => {
        const context =
          error instanceof MissingProviderError
            ? { kind: "wiring", hook: error.hook, provider: error.provider }
            : { kind: "runtime" };
        telemetry?.captureException(error, context);
      }}
    >
      {children}
    </ErrorBoundary>
  );
}
```

It is a wiring mistake, not a usage one: it shows up on the first render of the screen that forgot the provider. A hook of yours that needs a provider can throw the same class: `new MissingProviderError("useCart", "CartProvider")`.

## How AppProviders mounts the boundary

`AppProviders` already places the `ErrorBoundary` as **the outermost layer** (above Query, Theme and i18n), so an error from any provider or from the UI itself lands in the fallback. It is opt-in: the boundary only mounts if you pass `errorBoundary` with a `fallback`.

```tsx
import { AppProviders, ErrorState } from "tempest-react-sdk";

<AppProviders
  errorBoundary={{
    fallback: ({ error, reset }) => <ErrorState description={error.message} onRetry={reset} />,
    onError: (error, info) => reportToSentry(error, info),
  }}
  i18n={{ locale: "pt-BR", messages }}
>
  <App />
</AppProviders>;
```

The internal order is `ErrorBoundary → QueryProvider → ThemeProvider → I18nProvider`, i.e. the global boundary wraps everything.

## Where to place boundaries

- **One global** boundary in the app shell (via `AppProviders` or manually), with a generic fallback — the safety net.
- **Local** boundaries around optional widgets (side feed, charts, embeds) so an isolated error does not take down the whole screen. Each local boundary can have its own `fallback` and `resetKeys`.

## Recap

- `ErrorBoundary` catches **render** errors; `fallback` is a static node or a `({ error, reset })` render-prop.
- `onError(error, info)` forwards to telemetry; `info.componentStack` locates the failure.
- `resetKeys` resets the boundary when any value (by `Object.is`) changes — great with `location.pathname`.
- `useErrorHandler()` covers **async** errors by re-throwing into render; it accepts `unknown` and normalizes to `Error`; drops an abort (`isAbortLikeError`).
- `MissingProviderError` (`hook`, `provider`) is what an SDK hook throws outside its provider.
- `AppProviders` mounts the boundary as the outermost layer when you pass `errorBoundary={{ fallback }}`.
- Combine a global boundary with local boundaries around optional widgets.

## See also

- [Components — ErrorState](./components.md) — a ready-made fallback with retry
- [Status pages — ErrorPage](./components/status-pages.md) — a full-screen error page for `fallback`
- [App Providers](./app-providers.md) — where the global boundary is mounted
- [Logger](./logger.md) / [Telemetry](./telemetry.md) — destinations for `onError`
