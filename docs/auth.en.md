# Auth

Front-end authentication is always the same handful of problems: where to keep the session, how to protect a route, how to read what's inside the token, and what to do when it expires mid-deploy. The `auth` module of `tempest-react-sdk` solves each one with a small, independent piece — you take only what you need, without inheriting a whole auth framework.

Five pieces, all decoupled from one another:

1. `createAuthStore` — builds a Zustand store typed by the app's `TUser`.
2. `AuthGuard` — router-agnostic route gate.
3. `decodeJWT` / `isJWTExpired` — defensive JWT reading (no cryptographic validation).
4. `lazyWithRetry` — `React.lazy` with chunk retry + reload on final failure.
5. `createRefreshQueue` — coalesces concurrent refresh calls.

!!! info "Why loose pieces instead of one monolithic `<AuthProvider>`"
    Every Tempest app has a different user model, a different login flow, and a
    different backend. A monolithic provider would force everyone into a single
    shape. Five primitives compose freely: you can use the store without the
    guard, the guard without the JWT decoder, and so on.

!!! tip "The sign-in and sign-up screens"
    This module handles the session. The screen itself — layout, sign-in form,
    sign-up, "forgot password" — is in
    [Auth screens](components/auth-screens.md): `AuthPage` + `LoginForm`.

<!-- gallery:recipe-auth -->
[![Auth & Access Control in the gallery](assets/gallery/recipe-auth.webp)](gallery.md)

*Section `recipe-auth` of the [gallery](gallery.md) — run it locally to interact.*
<!-- /gallery -->

## Store — `createAuthStore<TUser>`

The SDK **does not own your user model**. You pass the `TUser` and get a typed Zustand store, already wired with `persist`.

```tsx
import { createAuthStore } from "tempest-react-sdk";

type SessionUser = { id: string; name: string; is_admin: boolean };

export const useAuthStore = createAuthStore<SessionUser>({
  name: "tempest-app-auth",
  storage: "local",
});

// inside a component: read state (re-renders on change)
function Header() {
  const { user, isAuthenticated, logout } = useAuthStore();
  return isAuthenticated ? <button onClick={logout}>Sign out {user?.name}</button> : null;
}

// outside React: write through getState()
useAuthStore.getState().setSession({
  user: { id: "u1", name: "Ana", is_admin: false },
  token: "eyJhbGciOi…",
});
useAuthStore.getState().logout();
```

Persists to `localStorage` (default) or `sessionStorage` (`storage: "session"`). Only `user` and `token` are persisted (`partialize`); after hydration, `isAuthenticated` is re-derived from `!!token` in `onRehydrateStorage`.

Extra options: `initialUser`, `initialToken` (useful for SSR hydration).

!!! tip "Select only what you need"
    `const isAuth = useAuthStore((s) => s.isAuthenticated)` re-renders only when
    `isAuthenticated` changes. Destructuring the whole store
    (`const { ... } = useAuthStore()`) subscribes to **every** slice and
    re-renders on any change — prefer the selector in hot components.

## Guard — `AuthGuard`

Router-agnostic: it's a pure if/else. You decide what to render in each branch — typically `<Outlet />` when authenticated and `<Navigate />` for the redirect.

```tsx
import { Navigate, Outlet } from "react-router";
import { AuthGuard } from "tempest-react-sdk";

export function ProtectedLayout() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return (
    <AuthGuard isAuthenticated={isAuthenticated} fallback={<Navigate to="/login" replace />}>
      <Outlet />
    </AuthGuard>
  );
}
```

`AuthGuard` takes `isAuthenticated`, `children`, and `fallback` — no opinion about the router. Compose with custom role guards by nesting a second guard inside `children`.

!!! note "Relationship with the routing module's `<RouteGuard>`"
    If you use the SDK's routing module, the declarative
    [`<RouteGuard>`](./routing.en.md) already covers the common case
    (`when` + `redirectTo`) right in the route tree. Use `AuthGuard` when you
    need imperative control over what renders in each branch, or when you're not
    using `<AppRouter>`.

## JWT — `decodeJWT` / `isJWTExpired`

A **payload-only** decoder — it does **not** validate the signature. Use it on the client for inspection/UX (show a name, hide an admin button, decide when to refresh). Real authorization always happens on the backend.

```ts
import { decodeJWT, isJWTExpired } from "tempest-react-sdk";

// decodeJWT THROWS when the token is malformed — wrap it in try/catch
try {
  const { header, payload, signature } = decodeJWT(token);
  console.log(payload.sub, payload.exp);
} catch {
  // token without 3 segments, or non-JSON header/payload
}

// isJWTExpired never throws — an invalid token counts as expired
const expired = isJWTExpired(token, 30); // 30s leeway → treated as expired 30s early
```

!!! warning "`decodeJWT` throws; it does not return `null`"
    On a malformed token, `decodeJWT` **throws** an `Error` — always wrap it in
    `try/catch`. `isJWTExpired`, on the other hand, is defensive: any decode
    error is treated as "expired" (`true`), so it's safe to call directly. The
    signature is `isJWTExpired(token, leewaySeconds = 0)`.

!!! danger "Never authorize on the client"
    A JWT payload is base64 — anyone can read and forge it. Use `decodeJWT` for
    UX only. Every real permission decision happens on the server, which
    validates the signature.

## Code-splitting — `lazyWithRetry`

`React.lazy` with chunk retry + a `window.location.reload()` fallback on final failure.

**Why it exists**: after a deploy, users with an open tab try to load chunks that have already been deleted (404). The retry with backoff usually picks up the new version; the reload resolves the case where the cached `index.html` is also stale.

```tsx
import { Suspense } from "react";
import { lazyWithRetry } from "tempest-react-sdk";
import { Spinner } from "tempest-react-sdk";

const Settings = lazyWithRetry(() => import("./Settings"), {
  retries: 3, // default
  initialDelay: 400, // default — exponential backoff: 400, 800, 1600ms
  reloadOnFinalFailure: true, // default
});

export function SettingsRoute() {
  return (
    <Suspense fallback={<Spinner />}>
      <Settings />
    </Suspense>
  );
}
```

### Pages that take props

The component does not lose its typing on the way through the wrapper. Its type is **inferred** from the module the factory resolves to, so a page with a required prop, one with an optional prop and one with no props at all all pass through — and the rendered element is still checked against the real props.

```tsx
import { Suspense } from "react";
import { lazyWithRetry } from "tempest-react-sdk";
import { Spinner } from "tempest-react-sdk";

interface EditorProps {
  mode: "edit" | "view";
}

function Editor({ mode }: EditorProps) {
  return <p>mode: {mode}</p>;
}

const LazyEditor = lazyWithRetry(() => Promise.resolve({ default: Editor }));

export function EditorRoute() {
  return (
    <Suspense fallback={<Spinner />}>
      <LazyEditor mode="edit" />
    </Suspense>
  );
}
```

!!! note "Prop checking still applies"
    Swapping `mode="edit"` for `mode="bogus"`, dropping the required prop or
    passing a prop that does not exist are all compile errors, exactly as on the
    component itself. The wrapper relaxes only the generic **constraint** —
    which used to demand a component with no props — never the inference.

!!! tip "Same for a route's `lazy`"
    A `TempestRouteObject`'s `lazy` field accepts the same set of components, so
    a route tree of typed pages goes through `defineRoutes` without a cast. See
    [Routing](./routing.en.md).

### Warming the chunk — `preload()`

The returned component carries a `preload()`. Call it when the route becomes **likely**, not when it is needed — hovering the link, opening the menu that holds it, finishing the step before it — and the chunk arrives before the user commits. The `Suspense` fallback simply never shows.

```tsx
<a href="/settings" onMouseEnter={() => void Settings.preload()}>
  Settings
</a>
```

The work is shared with the render path: whichever fires first performs the single fetch and the other awaits the same promise. Calling it repeatedly is safe.

!!! tip "Warming several routes at once"
    `preload()` returns the promise, so you can await a set of them:

    ```ts
    await Promise.all([Settings.preload(), Profile.preload()]);
    ```

    Or fire and forget — the rejection is already handled internally, so a speculative preload nobody awaits never becomes an `unhandledrejection`.

## Refresh queue — `createRefreshQueue`

Coalesces N concurrent refresh calls into **1** request. While one refresh is in flight, every extra call gets the **same** promise; when it resolves, they all resume together.

```ts
import { createRefreshQueue } from "tempest-react-sdk";

const refresh = createRefreshQueue(
  async () => {
    const { token } = await api.post<{ token: string }>("/auth/refresh");
    useAuthStore.getState().setToken(token);
  },
  { getToken: () => useAuthStore.getState().token },
);

// 5 simultaneous 401 requests → 1 single refresh, all resume:
await Promise.all([refresh(), refresh(), refresh(), refresh(), refresh()]);
```

!!! warning "Sharing the promise alone does not collapse a burst — pass `getToken`"
    A page that fires several requests at once gets several 401s back, but they **do not land inside one window**: the stragglers resolve after the first refresh already finished, find no promise to join, and each starts another one — rotating a token that is already fresh. Measured against a mock backend, five concurrent expired requests took **two** refreshes, not one.

    `getToken` closes that gap. Wired as `createApiClient`'s `refresh`, the queue is told, for each 401, which token that request was sent with: when it is no longer the current token, the rotation it was about to trigger already happened, so the call returns at once and the replay goes out with the new token. The same five requests then take exactly one refresh, and so do twenty.

    Called by hand, without that context, the queue falls back to the old mode: it remembers the token its last refresh installed and skips while that token is in place. That mode cannot tell "already refreshed" from "the refreshed token has expired" — both leave the same string in the store. Before 0.77.0 the client did not pass the context, and every token a refresh issued became unrefreshable once it expired: the 401 skipped the refresh, the replay failed, and `onUnauthorized` ended a healthy session.

!!! tip "Plug it straight into `createApiClient`"
    Pass the queue as `refresh` on the HTTP client — it calls it on every 401 and the coalescing happens for free, avoiding a storm of parallel refreshes hammering your auth endpoint.

Use it together with `createApiClient`:

```ts
const refresh = createRefreshQueue(async () => {
  await AuthService.refresh();
});

const api = createApiClient({
  baseURL: "...",
  refresh, // called on 401 — coalesces concurrent calls
  onUnauthorized: () => useAuthStore.getState().logout(),
});
```

## Ending the session — `createTempestAuth` and `onSessionEnd`

A session ends in three ways: the user clicks **Sign out** (`auth.logout()`); the client gives up on it — the refresh failed, or the replay after the refresh came back 401 again; or another account signs in on top of it (`auth.login()` with other credentials). In every case, every piece of state **derived from the user** has to go with it: this browser's push subscription, the persisted query cache, the background-sync queue, the user identified in telemetry. Otherwise the next account to sign in on this browser inherits what belonged to the previous one.

`createTempestAuth` has one place for that, and it runs on **all three** paths: `onSessionEnd`.

```ts
import { WebPushClient, WebPushUnsubscribeError, createTempestAuth } from "tempest-react-sdk";

interface User {
  id: string;
  name: string;
}

const ORPHANED_PUSH_KEY = "push-orphaned-subscriptions";

export const auth = createTempestAuth<User>({
  baseURL: "https://api.example.com",
  onSessionEnd: async (session) => {
    const push = new WebPushClient({
      vapidPublicKey: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U",
      onSubscribe: () => {},
      onUnsubscribe: (sub) =>
        session.api.delete("/webpush/subscribe", { body: { endpoint: sub.endpoint } }),
    });
    try {
      await push.unsubscribe();
    } catch (error) {
      if (!(error instanceof WebPushUnsubscribeError)) return;
      const pending: PushSubscriptionJSON[] = JSON.parse(
        localStorage.getItem(ORPHANED_PUSH_KEY) ?? "[]",
      );
      localStorage.setItem(ORPHANED_PUSH_KEY, JSON.stringify([...pending, error.subscription]));
    }
  },
});

await auth.logout();
```

Note `session.api`: by the time the hook runs, the store **has already been cleared**, so `auth.api` no longer sends any token. `session.api` is a client that still sends the ended session's access token — that is how the `DELETE` goes out authenticated. It never refreshes and never ends a session: a 401 there just rejects.

And the push `unsubscribe()` releases the browser subscription **even when the `DELETE` fails** (see [Push → Unsubscribing](./push.en.md#unsubscribing-what-almost-everybody-gets-wrong)). That is what closes the automatic path: when the session expires, the server already refuses the token, the `DELETE` comes back 401 — and the browser stops receiving the previous account's notifications all the same. `WebPushUnsubscribeError` carries the `subscription` with its `endpoint`: the example keeps it to resend the `DELETE` once there is a session again, instead of waiting for the next send's `404`/`410`.

!!! warning "Inside the hook, use only `session.api` — never `auth.login()`"
    When the hook runs the store is already empty: `auth.api` goes out with no token, and its 401 ends nothing (the automatic end and a `logout()` with no session do not wait on the hook in progress, precisely so a call from inside it does not wait on itself). `auth.login()`, though, **always** waits on the teardown in progress — that is what keeps the new account from starting while the previous one is still being cleared — so called from inside the hook it waits on the hook itself and never settles. The SDK cannot tell the hook from an outside caller (the browser has no async context), so this is a documented rule, not a runtime check. `session.api` is the client made for the hook.

!!! tip "Clear every per-user state here"
    The hook is the single teardown point: the push above, and next to it any other state that belongs to the account — the persisted query cache, the service worker's background-sync queue, the authenticated response caches, the telemetry user, the resumable-upload records. Compose them all inside the same `onSessionEnd`, each independent step with its own `.catch`, so one failure does not skip the others.

    The resumable-upload records keep the signed-out account's upload URL and `Idempotency-Key`, and only go away when the upload completes or on `abort({ discard: true })`. Clear them with `createLocalUploadStorage().clear()` (it removes everything under the `tempest-upload:` prefix) and pass `createResumableUpload` the preset's own `getToken: auth.getToken` (which binds the record to the session, see [`auth.sessionKey()`](#the-session-as-a-key-authsessionkey)) or `getPrincipal` — details in [Resumable upload → One record per user](./resumable-upload.en.md#one-record-per-user-getprincipal-and-clear):

    ```ts
    import { createLocalUploadStorage, createTempestAuth } from "tempest-react-sdk";

    export const auth = createTempestAuth({
      baseURL: "https://api.example.com",
      onSessionEnd: () => {
        createLocalUploadStorage().clear();
      },
    });
    ```

### The order, exactly

On all three paths — `logout()`, the automatic end and the account switch — the sequence is the same:

| Step | What happens | Synchronous? |
| --- | --- | --- |
| 1 | Any refresh in flight is **superseded**: it can no longer reinstall the ending session's tokens | yes |
| 2 | The store and the stored refresh token are cleared — `isAuthenticated` is already `false` | yes |
| 3 | `onSessionEnd` runs with `{ reason, user, token, api, elsewhere }` — `elsewhere` is `false` on all three of this tab's paths | may be `async` |
| 4 | On the automatic end with `redirectTo`, the browser navigates; on an account switch, the new session is installed — both **after** the hook, even if it threw | — |

`reason` is `"logout"` for an explicit `logout()`, `"expired"` when the client ended it and `"switch"` when a `login()` replaced the session. On `"logout"` and `"switch"` the token is usually still valid; on `"expired"` the server has already refused it, so treat the authenticated call as best-effort and keep the local half of the teardown independent of it.

`logout()` returns `Promise<void>`: the store is cleared before the first `await`, so callers that ignore the promise see the signed-out state at once. The promise resolves when the hook finished and rejects with its error — and an un-awaited `logout()` whose hook throws becomes an `unhandledrejection` instead of losing the error. On the automatic path the hook's error is swallowed — the request that ended the session already rejects with its own 401.

The hook runs **once per session**: a second `logout()`, or the other requests of a burst of 401s, find no session left to end. Only the call that ended the session navigates to `redirectTo`.

### Switching accounts — `reason: "switch"`

`auth.login()` with another account while a session is live ends the previous one through the same path, without you having to call `logout()` first:

1. the new credentials go to the backend — **nothing changes yet**. If the login fails, the previous account stays signed in, with its in-flight refresh intact;
2. once the credentials are accepted, the epoch moves and the store is cleared (steps 1 and 2 of the table);
3. `onSessionEnd` runs with `reason: "switch"`, the **previous** account's `user` and `token`, and a `session.api` that still sends its token;
4. only then are the new account's tokens installed, and `login()` resolves with the new user.

Why the hook runs **before** the new account is installed: the previous account's teardown — clearing the persisted cache, the background-sync queue — has to finish before the new account's requests start filling them; in the reverse order it would wipe (or race with) the new account's data. The cost is a window in which `isAuthenticated` is `false` while the hook runs — a route guard may react to it, so keep the hook short. A hook error here is swallowed: the login itself succeeded.

A `logout()` whose teardown is still running is awaited the same way: `logout()` followed by `login()` without `await` does not install the new account before the previous one's hook finished — the hook clearing account A's state never runs alongside account B.

A `login()` whose session moved while its request was in flight — a `logout()` in between, for example — rejects with `SessionSupersededError` and installs nothing. The same holds for the `mePath` `GET` that `login()` sends after installing the token: a profile that arrives after a `logout()` (or after `logout()` + another account's `login()`) is discarded, instead of landing in the store next to the next account's token.

And when the `mePath` `GET` **fails** — a 500, a 401, the network dropping —, `login()` undoes the sign-in before rejecting with that error: the refresh token it brought is revoked (`logoutPath`, in body mode), the store and the stored refresh token are cleared, and `onSessionEnd` runs with `"expired"` for it, since its token already notified the store's listeners. When `login()` rejects, no session is left — not even the previous one, which already ended with `"switch"` once the new credentials were accepted. Up to 0.92.0 the new token stayed installed next to a `null` user, with `isAuthenticated` `true` for nobody (#748). The same holds for `restore()` and for the account switch a `refresh()` detects. Before undoing, the tab checks the shared storage, as `logout()` does: when another tab signed in with another account while `mePath` was answering, this tab's session ended there — `onSessionEnd` runs with `"switch"` and `elsewhere: true`, `login()` rejects with `SessionSupersededError`, and the other account's session is neither revoked nor cleared.

The same holds when the user comes embedded in the response and **`parseUser` throws** — a zod `UserSchema.parse(data.user)` refusing a payload it does not recognize, for instance: `login()` undoes the sign-in the same way (revokes the refresh token, clears the store, `onSessionEnd` with `"expired"`) and rejects with the `parseUser` error. Up to 0.103.0 `parseUser` ran outside that undo, and an error from it left the new token installed next to a `null` user (#914). It applies to `login()`, `restore()` and the account switch of `refresh()`.

!!! warning "A token response without `access_token` is refused"
    A login or refresh that answers `2xx` without a usable `access_token` — missing field, empty string, a number, an empty body — or with a `refresh_token` that is neither a string nor `null` rejects with a `TempestApiError` of `status: 502` and `code: "INVALID_TOKEN_RESPONSE"`, and **nothing** is installed: the previous session, if any, stays as it was. Up to 0.103.0 the token became `undefined`, which the preset's `getToken() !== null` read as signed in: `sessionKey()` returned a key for nobody, the refresh token in the body was stored, and a refresh replayed the request without `Authorization` (#914). The check runs on what `parseTokens` returns, so it holds for a custom `parseTokens` too. `refresh_token: null` counts as absent — the shape of a backend that keeps the refresh token in a cookie. The `detail` is written by the SDK (`tempest.error.invalidTokenResponse`), so `useDescribeApiError` shows it in the active locale; to change the sentence, map the code in `codes`.

### Refresh in flight and account switching — `SessionSupersededError`

A refresh is a network round trip, and the session can end in the middle of it. Every refresh is bound to a **session epoch**, which `logout()` and a `login()` whose credentials were accepted increment. A refresh that resolves after its epoch ended discards what it brought back and rejects with `SessionSupersededError` — and the client passes that error through **without** calling `onUnauthorized`, because the current session (maybe another account that just signed in) did nothing wrong. A request sent during an ended session that comes back 401 is refused the same way — the replay after a refresh included — instead of being replayed as whoever is signed in now or ending their session. And a request sent **without** a token that comes back 401 after an account signed in just rejects with the 401: it neither refreshes nor ends the new session.

The same holds for a **successful** response: a request sent with the token of a session that ended before the response landed rejects with `SessionSupersededError` instead of resolving. The data is the signed-out account's, and the caller's continuation — a `mutation`'s `onSuccess` with `setQueryData`, a `setState` — would hand it to the account signed in now; up to 0.86.0, an A `mutation` crossing `logout()` wrote A's data into B's cache, on screen and in the offline snapshot (security audit run-14, #609). A request sent without a token belongs to no account and resolves as usual. Reproduced in `src/query/offline-persistence.session-end.test.ts` (`npx vitest run src/query/offline-persistence.session-end.test.ts`).

Before 0.77.0, a refresh in flight during `logout()` reinstalled the old tokens and flipped `isAuthenticated` back to `true`; with `logout()` + `login(B)` in between, it replaced B's token with A's — the screen showed B, and every request went out as A.

The error is an abort, not a failure, and the SDK already treats it that way: `isAbortLikeError(error)` recognises it, `describeApiError` returns `""` for it, and `useToast()`, `ErrorState` with `error`, `AuthForm`, `DataTable` and `useErrorHandler` show nothing (#895) — see [HTTP → An abort is not an error](./http.md#an-abort-is-not-an-error-isabortlikeerror). Where your own code has to drop the result, the test is one call:

```ts
import { SessionSupersededError, createTempestAuth } from "tempest-react-sdk";

const auth = createTempestAuth({ baseURL: "https://api.example.com" });

export async function loadOrders(): Promise<unknown[] | null> {
  try {
    return await auth.api.get<unknown[]>("/api/orders");
  } catch (error) {
    if (error instanceof SessionSupersededError) return null;
    throw error;
  }
}
```

Refreshes also collapse per **rotation**, not just per overlap in time: a 401 whose request left with a token the same session has since replaced replays with the new token and refreshes nothing. Three expired requests take one refresh, whether their 401s arrive together or one after another.

#### Signed-out request and a `login()` in the middle: when the replay gains a token

A request sent **without** a token can be replayed by two paths, and they answer differently on purpose (rule decided in #657):

| Path | The request comes back… | A `login()` is in flight | Outcome |
| --- | --- | --- | --- |
| 401 cycle (`refresh`) | `401` | yes, and installs its token | replays **with** the login's token |
| [`retry`](./http.en.md#built-in-retries) | `503`, network error… | lands during the backoff | rejects with `SessionSupersededError`, no replay |

The 401 is the server saying the anonymous request did nothing and needs a session; the login was already in flight when it arrived, and replaying with its token is the 401 contract (#496). A `retry` failure says nothing about credentials, and the server may have acted on the anonymous attempt: sending the replay with a token changes the request's authority without anyone asking (#643). What both paths share — and what protects data — is that a request sent **with** a token is never replayed under another session. Pinned in `src/auth/create-tempest-auth.replay-rule.test.ts`.

### Several tabs — the session belongs to the origin, not the tab

With `storage: "local"` (the default), every tab of the app reads and writes the **same** keys: `tempest-auth` (the `{ user, token }`), `tempest-auth-refresh` and `tempest-auth-lineage`. So there is one session for the whole origin, and each tab **follows** what another one wrote — on the browser's `storage` event and, before any refresh, `logout()`, ending of the session or write of the `mePath` user, by comparing the stored session with the one it holds in memory.

The comparison is by the session's **lineage**: an identifier `login()` mints and every rotation keeps. The same lineage is the same session, rotated; another lineage is another sign-in — of another account or of the same one:

| In the other tab | In this tab |
| --- | --- |
| rotated the same session | adopts the new token; the request that came back 401 replays with it, **without** refreshing again |
| `logout()` | the session ends here too: store cleared, `onSessionEnd` with `reason: "logout"` and `elsewhere: true` |
| `login()` — as another account or the same one | this tab's session ends here (`reason: "switch"`, `elsewhere: true`) and the new one is adopted |

What this tab **never** does is redeem a refresh token that is not its session's, or write over the session another tab installed. A request in flight from the ended session rejects with `SessionSupersededError`, as on an account switch in the same tab — and so does a `login()` of this tab still waiting for `mePath`: the profile that arrives is discarded instead of being written next to another account's token.

Two tabs refreshing together — typically the browser reopening several tabs, each calling `auth.refresh()` at boot — do **not** redeem the same refresh token twice: the redemption runs under an origin-wide [Web Lock](https://developer.mozilla.org/docs/Web/API/Web_Locks_API), and the tab that waited adopts the token the other one brought back. That matters with a backend that detects reuse (the tempest-fastapi-sdk does): the second redemption of the same token revokes the whole family and ends the session in every tab. Without the API (SSR, an old browser) or after waiting 10 seconds, the redemption goes ahead without the lock, as before.

```ts
import { createTempestAuth } from "tempest-react-sdk";
import { QueryClient } from "@tanstack/react-query";

interface User {
  id: string;
  name: string;
}

export const queryClient = new QueryClient();

export const auth = createTempestAuth<User>({
  baseURL: "https://api.example.com",
  onSessionEnd: async (session) => {
    queryClient.clear();
    if (session.elsewhere) return;
    await session.api.post("/api/telemetry/session-end", { body: { reason: session.reason } });
  },
});
```

Note `elsewhere`. The in-memory cache (`queryClient.clear()`) belongs to this tab, so it goes in every tab. What the **origin shares** — IndexedDB, Cache Storage, a push subscription, a call to the server — the other tab already tore down when it ran its hook. On `"switch"`, redoing it here would wipe what the new account already wrote: skip it when `session.elsewhere` is `true`.

!!! info "Why it used to be different"
    Up to 0.80.0 each tab kept the session in memory only and re-read the stored refresh token on every refresh. A tab left open as A after logout, with B signing in on the same browser, redeemed **B's** refresh token on its next 401 and persisted `{ user: A, token: B }` — the screen showed A and every request went out as B (#524). And a refresh in one tab made the other refresh again on its next 401, rotating the first tab's token away.

    Up to 0.81.0 continuity was decided by comparing the **user**. A tab whose `login()` was still waiting for `mePath` had a `null` user; if another tab signed in as another account in that window, the stored user was `null` too, and `null === null` passed for "same account": the tab adopted B's token as a rotation and its `/me` persisted `{ user: A, token: B }` (#544). When the `storage` event had not arrived yet, it was B's tab that ended up showing A next to B's refresh token. A session persisted before lineages existed keeps following the old rule until the next login.

!!! tip "With `sessionStorage`, nothing changes"
    With `storage: "session"`, each tab has its own `sessionStorage` and its own session — none of this applies.

In tests, or under hot reload, when several presets are built in one window, `auth.dispose()` removes the `storage` listener. An app keeps one preset for the page's lifetime and does not need to call it.

### The session as a key — `auth.sessionKey()`

A resource that belongs to **one** session — an SSE stream, an upload in progress — needs to know when the session changed, not when the token changed: the token rotates on every refresh, the session does not. `auth.sessionKey()` answers exactly that. It is the lineage of the previous section while someone is signed in, and `null` when nobody is:

```ts
import { createTempestAuth } from "tempest-react-sdk";

export const auth = createTempestAuth({ baseURL: "https://api.example.com" });

await auth.login({ email: "a@example.com", password: "secret" });
const sessionOfA = auth.sessionKey();

await auth.refresh();
console.log(auth.sessionKey() === sessionOfA);

await auth.login({ email: "b@example.com", password: "secret" });
console.log(auth.sessionKey() === sessionOfA);

await auth.logout();
console.log(auth.sessionKey());
```

```text
true
false
null
```

You rarely call it by hand — the pieces that depend on it read it on their own from what the preset returned (since 0.82.0):

| You pass | Who reads the session | What changes |
| --- | --- | --- |
| `client: auth.api` to `useTicketEventStream` / `createTicketEventStream` | the SSE stream | closes A's stream on B's `login()`, does not reopen on rotation, stays still while signed out — see [SSE → switching accounts](./sse.en.md#switching-accounts-in-the-same-tab-sessionkey) |
| `getToken: auth.getToken` to `createResumableUpload` | the resumable upload | the record survives rotation and an account switch stops the upload — see [Resumable upload](./resumable-upload.en.md#one-record-per-user-getprincipal-and-clear) |

The binding is to the **object** the preset returned: `auth.api` and `auth.getToken`. A wrapper (`() => auth.getToken()`), a client of your own or a spread copy carries no session and keeps the previous behaviour — for those, pass `auth.sessionKey` as `sessionKey`/`getPrincipal`.

A session **restored** by `auth.refresh()` with none installed — the boot restore from the cookie, an OAuth callback — is a sign-in like any other and gets a lineage of its own, as `login()` does. A second tab restoring at the same time adopts that session, lineage included, without seeing an account switch or running `onSessionEnd`; and a reload on the same session keeps the key.

A session persisted **before** lineages existed has no lineage in storage; its key is minted by the preset, in memory, and lasts as long as that session: it survives rotations, changes when the session ends or is replaced, and is never another session's. Writing a lineage for it would make every other tab holding the same session see an account switch, so it stays in memory — the cost is that a reload mints another key, and an upload bound to that session starts over instead of resuming. The next `login()` gives the session a lineage and the cost goes away.

!!! info "Up to 0.82.0: one key for every session without a lineage (#561)"
    Both sessions above answered the same constant, `"unlineaged"`, whatever the account. Account A, restored from the cookie, left an upload half-done with `getToken: auth.getToken` and signed out; account B, restored the same way, had the **same** key: B's upload sent `HEAD`/`PATCH` to A's upload URL with B's Bearer and reused A's `Idempotency-Key`. Reproduced in `src/auth/create-tempest-auth.restore.test.ts` and `src/http/resumable-upload.session.test.ts` (`npx vitest run src/auth/create-tempest-auth.restore.test.ts src/http/resumable-upload.session.test.ts`).

### Binding a promise to its session — `withSession`

`auth.api` already refuses a response of a session that ended. A promise of **yours** — a plain `fetch`, an IndexedDB read, a third-party SDK — does not go through it: if it starts in A's session and resolves after `logout()` + `login(B)`, whoever consumes it gets A's data as if it were B's. The `.then(() => queryClient.setQueryData(...))` puts that data on B's screen, and the [offline cache](./query.md#with-createtempestauth-pass-auth) writes it to B's snapshot. Resetting the `QueryClient` does not reach that data, because it arrives **after** the reset.

`withSession(auth, fn)` binds the function to the session it is called in (#892):

```ts
import { QueryClient } from "@tanstack/react-query";
import { createTempestAuth, isAbortLikeError, withSession } from "tempest-react-sdk";

interface User {
  id: string;
}

const auth = createTempestAuth<User>({ baseURL: "https://api.example.com" });
const queryClient = new QueryClient();

const loadDraft = withSession(auth, async (id: string): Promise<string[]> => {
  const response = await fetch(`https://api.example.com/drafts/${id}`);
  return (await response.json()) as string[];
});

export async function openDraft(id: string): Promise<void> {
  try {
    const draft = await loadDraft(id);
    queryClient.setQueryData(["draft", id], draft);
  } catch (error) {
    if (isAbortLikeError(error)) return;
    throw error;
  }
}
```

1. On every call, `loadDraft` reads `auth.sessionKey()` before running the function.
2. When it settles, it reads it again. If another session — or nobody — is installed, it rejects with `SessionSupersededError` instead of handing over the result.
3. The `setQueryData` comes **after** the `await`: it only runs when the result belongs to the current session.

The rules are `auth.api`'s:

- **A rotation is not a switch.** The key is the lineage, not the token: a refresh in the middle keeps the result.
- **A new login into the same account is a switch.** Every `login()` creates a new session.
- **Started signed out, delivered.** An operation started with nobody signed in carries no account's data: the public catalog of the sign-in screen keeps working if someone signs in before it arrives.
- **An error is dropped too.** A 403 of A's session is not B's; the function rejects with `SessionSupersededError` instead.

Arguments pass through, so the function works as a `queryFn` and a `mutationFn` with no adapter: `queryFn: withSession(auth, fetchOrders)`. On screen, `SessionSupersededError` is an abort: the funnel (`describeApiError`/`useDescribeApiError`) returns `""` for it and the SDK components that show errors render nothing — no filter in the app. For code that decides ahead of the funnel, `isAbortLikeError(error)`.

!!! tip "A `queryFn` started in A does not need it"
    The `clear({ resetClient: true })` at the end of the session **cancels** the query in flight: it rejects with `CancelledError` and A's data never enters the client (measured in `src/query/offline-persistence.signed-in-write.test.ts`). `withSession` is for the promise that is not a query — the one that ends in a `setQueryData` or a `setState`.

What no primitive covers: an **app** store still holding A's data when a read **starts** in B's session. As far as anything can tell, that read is B's. Clear such stores in `onSessionEnd`.

### Sign-in outside `login()` — `auth.restore()`

The refresh cookie belongs to the **browser**, not to the session the store holds. It changes hands without going through `login()`: an OAuth or magic-link callback writes the cookie of the account that just signed in, and with `storage: "session"` another tab signing in as B swaps the cookie under the tab still showing A. That tab's next `refresh()` redeems **B's** cookie with **A's** session still installed.

When both access tokens are JWTs with a `sub` — the tempest-fastapi-sdk case — the preset sees that the `sub` changed and treats the redemption as an **account switch**, like a `login()`: A's session ends with `onSessionEnd` `"switch"`, B gets a lineage and a `sessionKey()` of its own, B's user is loaded (`parseUser`, then `mePath`), and `refresh()` resolves with B installed. The request of A that triggered the refresh is **not** replayed as B: it rejects with `SessionSupersededError`. A rotation of the same account (same `sub`) is still a rotation — same key, no `onSessionEnd`, the upload resumes. A `logout()` or `login()` landing between the redemption and the switch wins: the switch is discarded (B's refresh token revoked in body mode) and `refresh()` rejects with `SessionSupersededError`, instead of installing B over whoever signed out or just signed in (#591).

**An explicit login wins over the switch** (#595). With a `login(C)` in flight — called by the user, not a `restore()` nor another switch —, the `refresh()` that redeems B discards the switch the same way: B's refresh token is revoked in body mode, `refresh()` rejects with `SessionSupersededError` and `login(C)` installs C. Up to 0.84.0 "the first response wins" applied: the switch to B moved the epoch first, `login(C)` landed afterwards and was the one discarded — the user asked for C and ended as B. If `login(C)` fails, the session that was installed stays; if the switch was already under way when `login(C)` started, the login supersedes it when it installs C. Reproduced in `src/auth/create-tempest-auth.explicit-login.test.ts` (`npx vitest run src/auth/create-tempest-auth.explicit-login.test.ts`).

With an **opaque** token there is no `sub` to compare, and the client cannot tell "A rotated its token" from "the cookie is now B's". Comparing the `mePath` user would cost a request per rotation and reopen #544 (two sign-ins whose user has not loaded yet look alike). So there the redemption still counts as a rotation, and whoever knows a sign-in happened outside `login()` — the app, on its callback route — says so with `auth.restore()`:

```ts
import { createTempestAuth } from "tempest-react-sdk";

interface User {
  id: string;
  name: string;
}

export const auth = createTempestAuth<User>({
  baseURL: "https://api.example.com",
  mePath: "/api/auth/me",
  withCredentials: true,
  logoutPath: "/api/auth/logout",
});

export async function bootSession(): Promise<boolean> {
  try {
    await auth.refresh();
    return true;
  } catch {
    return false;
  }
}

export async function finishOAuthCallback(): Promise<User | null> {
  return auth.restore();
}
```

- `restore()` redeems the refresh credential (the cookie, or the stored refresh token in body mode) **as a new sign-in**: whatever it brings replaces the installed session, with `onSessionEnd` `"switch"` when there was one, a new lineage and the user loaded. It resolves with the user, like `login()`.
- A failed redemption leaves the current session untouched. A `logout()` or `login()` during `restore()` supersedes it: it rejects with `SessionSupersededError` and the new token is discarded.
- **Two tabs calling `restore()` together redeem once** (#594). The redemption holds a second origin-wide Web Lock until the new session is installed; the other tab waits, adopts that session (its own, if any, ends with `"switch"` and `elsewhere: true`) and resolves with the same user. A `refresh()` that waited behind the `restore()` follows the new session and rejects with `SessionSupersededError`, instead of presenting again the refresh token the `restore()` already spent. Until 0.84.0 the second tab redeemed again: the spent token — and a backend with reuse detection revoked the family — or none at all, because the first tab's teardown had already cleared the storage. Reproduced in `src/auth/create-tempest-auth.restore-tabs.test.ts` (`npx vitest run src/auth/create-tempest-auth.restore-tabs.test.ts`).
- **The boot keeps `refresh()`**: a reload must not end the session. `restore()` where no sign-in happened costs a needless switch — an upload bound to the session starts over instead of resuming.

**Known session: `auth.isSessionKnown()`** (#596). It is `false` while the session is still being decided — a `login()`, a `restore()` or an account switch in flight, or the boot `refresh()` restoring the session from the cookie with no token installed — and `true` otherwise, signed in or signed out. It is the signal a per-account store needs so it does not stamp data while the owner is unknown; `persistQueryClientOffline({ queryClient, auth })` reads it on its own (see [offline cache](query.md)). It says nothing about the profile: the `refresh()` that restores the session installs a token and a `sessionKey()` without loading the user.

!!! info "Up to 0.83.0: another account's cookie counted as a rotation (#579)"
    With A still installed, the `refresh()` that redeemed B's cookie kept A's lineage: `sessionKey()` answered A's key for B, B's resumable upload sent `HEAD`/`PATCH` to A's upload URL with B's Bearer and A's `Idempotency-Key`, the store kept A's user next to B's token, and the request of A that triggered the refresh was replayed **as B**. With the control — A signs out first — B got another key. Reproduced in `src/auth/create-tempest-auth.subject.test.ts` and `src/http/resumable-upload.session.test.ts` (`npx vitest run src/auth/create-tempest-auth.subject.test.ts src/http/resumable-upload.session.test.ts`).

### Cookie refresh and server-side logout — `logoutPath`

With `withCredentials: true`, the refresh token lives in an HttpOnly cookie, and `logout()` cannot reach it: it clears the store and the stored refresh token, while the cookie stays in the browser, redeemable until the backend revokes it. Two pieces close this.

The first is the preset's own and has no option: **a 401 from a request that left without a token, while no session is installed** (no access token and no stored refresh token), **just rejects with the 401** — it does not start a refresh. Before, that 401 arrived after `logout()`, the refresh went out with A's cookie, and the next person on the browser acted as A (#474).

With a `login()` in flight, that 401 **waits for the login to settle**, still without a refresh: if the login installed a token, the request replays with it; if it failed, the request rejects with the 401 and the client stays signed out. Up to 0.77.0, the login in flight counted as "a session is coming" and the 401 started a refresh — which went out with whatever cookie the browser held, the departed account's. A failed login as B left the client signed in as A; a successful one could have its cookie overwritten by that refresh's late `Set-Cookie`, and the next refresh installed A's token while the store showed B (#496).

Restoring the session from the cookie when the app reloads still works: call `auth.refresh()` at boot, explicitly. That is the legitimate path — the app decides to restore — rather than a side effect of any anonymous request. A tokenless request that comes back 401 **while** that boot refresh is in flight joins it and replays with the restored token; and a 401 with no session at all ends nothing — it does not run `onSessionEnd`, does not navigate to `redirectTo` and does not supersede the boot refresh.

!!! warning "Migration: cookie-mode apps that restored the session through an anonymous request"
    Up to 0.77.0, with `withCredentials: true` and an empty store — `storage: "session"` in a new tab, cleared storage, or the first load after a logout —, the app's first request came back 401, the preset refreshed through the cookie, and the session "came back on its own". That is gone: it is exactly the path that signed the departed account back in. **Call `auth.refresh()` at boot**, before rendering the protected area, and treat a rejection as "signed out". With the store persisted in `localStorage` (the default) and an access token stored, nothing changes.

The second piece is revoking on the server: pass `logoutPath`, and an explicit `logout()` sends a `POST` to that route with the ended session's credentials — its access token, and the body `refreshBody` builds from the stored refresh token (`{ refresh_token }` in body mode; no body in cookie mode, where the cookie goes along).

```ts
import { createTempestAuth } from "tempest-react-sdk";

interface User {
  id: string;
  name: string;
}

export const auth = createTempestAuth<User>({
  baseURL: "https://api.example.com",
  mePath: "/api/auth/me",
  withCredentials: true,
  csrf: true,
  logoutPath: "/api/auth/logout",
  onLogoutError: (error) => console.error("server-side logout failed", error),
});

export async function restoreSession(): Promise<boolean> {
  try {
    await auth.refresh();
    return true;
  } catch {
    return false;
  }
}

export async function signOut(): Promise<void> {
  await auth.logout();
  window.location.assign("/login");
}
```

- The store is cleared **before** the revocation finishes: `isAuthenticated` is already `false` when `logout()` returns, as always.
- The promise `logout()` returns waits for the revocation. That is why `await auth.logout()` before navigating matters: a hard navigation aborts the request in flight.
- Revocation is **best-effort**: a network failure, `4xx` or `5xx` is swallowed, and the user is signed out all the same.
- A `login()` started while the revocation is in flight waits for it, because the logout response clears the auth cookies and, arriving later, would clear the new account's.
- An explicit `logout()` revokes, and so does an account switch (`"switch"`) — **in body mode only**: the replaced session's refresh token is still in the client's hands, and the tempest-fastapi-sdk revokes by rotation family, so the new session is untouched even when it is the same account. In cookie mode a switch does not revoke, since the browser's cookie is already the new account's. On `"expired"` the server has already refused the session.
- Two overlapping `logout()` calls each send their own revocation, and `login()` waits for **all** of them — at most 10 seconds: a revocation that never answers delays the sign-in, it does not block it.
- A `logout()` during a `login()` or refresh in flight: in cookie mode, the revocation waits for its response (within the same 10-second bound), since that response is what sets the ending session's cookie; in body mode, the refresh token the superseded response brings back is revoked separately.
- That holds for a refresh in **any tab** of the origin, not only the one that called `logout()` (#913). In cookie mode with `storage: "local"`, the revocation goes out under the same refresh [Web Lock](https://developer.mozilla.org/docs/Web/API/Web_Locks_API) every redemption holds: a refresh another tab already has in flight answers first, its `Set-Cookie` lands in the shared jar, and the revocation carries the rotated cookie. Up to 0.103.0 the revocation carried the pre-rotation cookie and, against a backend that revokes only the cookie it is presented, the rotated one survived: the next boot `refresh()` restored the account that signed out. The wait stays within the same 10-second bound; without the API (SSR, an old browser), with `storage: "session"` or past that bound, the revocation goes out without the lock and waits only for its own tab's requests, as before. Reproduced in `src/auth/create-tempest-auth.cross-tab-logout.test.ts` (`npx vitest run src/auth/create-tempest-auth.cross-tab-logout.test.ts`).
- A failed revocation calls `onLogoutError(error)` and, in a dev build, warns in the console — `logout()` resolves all the same.

!!! warning "Without server-side revocation, the departed account stays restorable by the boot `refresh()`"
    The preset never refreshes on its own after `logout()`, but A's HttpOnly cookie is still in the browser and still valid on the server when `logoutPath` is not configured (the default), when the revocation fails (network, `4xx`, `5xx`) or when it takes longer than 10 seconds. In that case, the next load that calls `auth.refresh()` at boot restores A for whoever is at the browser — it is the same cookie, and nothing on the client tells "A reloaded the page" from "A left and someone else opened the app". Only the server closes this: configure `logoutPath` with the route that revokes the cookie and handle `onLogoutError`. A backend with stateless (JWT) refresh tokens, which cannot revoke, leaves this window open until the cookie expires.

    That is why, in a dev build, `withCredentials: true` without `logoutPath` warns in the console once per store. A warning, not a requirement: requiring `logoutPath` would break the app whose backend cannot revoke — and would close nothing for it, since a route that answers `404` revokes nothing — and refusing the boot `refresh()` after a logout would break the sign-ins that set the cookie outside `login()`, such as an OAuth callback.

!!! info "The route in tempest-fastapi-sdk"
    `make_auth_router` mounts `POST /auth/logout` (`204`, idempotent) when the service stores refresh tokens in the database (`refresh_token_model`): in body mode it reads `{ refresh_token }`, in cookie mode it reads the cookie and deletes both auth cookies. With `AUTH_TOKEN_DELIVERY=both`, the cookie route is `/auth/cookie/logout`. A stateless (JWT) refresh token cannot be revoked, and the route does not exist — there the cookie only dies when it expires.

## Complete example — login, guard, and refresh together

A real app stitches all five pieces together. This is the complete, copy-pasteable skeleton:

```ts
// auth-store.ts
import { createAuthStore } from "tempest-react-sdk";

export type SessionUser = { id: string; name: string; email: string };

export const useAuthStore = createAuthStore<SessionUser>({
  name: "tempest-app-auth",
  storage: "local",
});
```

```ts
// api.ts
import { createApiClient, createRefreshQueue } from "tempest-react-sdk";
import { useAuthStore } from "./auth-store";

const refresh = createRefreshQueue(async () => {
  const res = await fetch("/api/auth/refresh", { method: "POST", credentials: "include" });
  const { token } = (await res.json()) as { token: string };
  useAuthStore.getState().setToken(token);
});

export const api = createApiClient({
  baseURL: "/api",
  getToken: () => useAuthStore.getState().token,
  refresh, // called on 401 → coalesce → retry the original request
  onUnauthorized: () => useAuthStore.getState().logout(),
});
```

```tsx
// LoginPage.tsx
import { useNavigate } from "react-router";
import { useAuthStore, type SessionUser } from "./auth-store";
import { api } from "./api";

export function LoginPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((s) => s.setSession);

  async function handleSubmit(email: string, password: string) {
    const { user, token } = await api.post<{ user: SessionUser; token: string }>("/auth/login", {
      body: { email, password },
    });
    setSession({ user, token });
    navigate("/", { replace: true });
  }

  return <form onSubmit={(e) => e.preventDefault()}>{/* ...fields... */}</form>;
}
```

```tsx
// ProtectedLayout.tsx
import { Navigate, Outlet } from "react-router";
import { AuthGuard } from "tempest-react-sdk";
import { useAuthStore } from "./auth-store";

export function ProtectedLayout() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return (
    <AuthGuard isAuthenticated={isAuthenticated} fallback={<Navigate to="/login" replace />}>
      <Outlet />
    </AuthGuard>
  );
}
```

The flow: login calls `setSession`, persisting `user` + `token`. `ProtectedLayout` reads `isAuthenticated` from the store. Every request injects the token via `getToken`; on a 401, `createApiClient` calls the (coalesced) refresh queue and retries the request. If the refresh fails, `onUnauthorized` fires `logout()` and the guard redirects to `/login`.

## Recap

- **`createAuthStore<TUser>`** — typed, persisted Zustand store; you own the `TUser`.
- **`AuthGuard`** — router-agnostic if/else; you choose `children` and `fallback`.
- **`decodeJWT`** throws on an invalid token; **`isJWTExpired`** is defensive and never throws. For UX only, never for authorization.
- **`lazyWithRetry`** — survives stale post-deploy chunks with backoff + reload.
- **`createRefreshQueue`** — N concurrent refreshes become 1.
- **`onSessionEnd`** — per-user teardown on `logout()` **and** on automatic expiry, with `session.api` still authenticated.
- **`SessionSupersededError`** — a refresh or request from a session that already ended; drop it, do not sign out. It is an abort: `isAbortLikeError` recognises it and the error funnel shows nothing for it.
- **Several tabs** — with `storage: "local"` the session belongs to the origin: logout, account switch and refresh in one tab reach the others, with `elsewhere: true` in the hook.
- **`logoutPath`** — revokes the refresh token (or cookie) on the server on `logout()`; restore the session at boot with `auth.refresh()`.
- **`auth.sessionKey()`** — the session as a key: changes on `login()`, not on rotation; `auth.api` and `auth.getToken` carry it to SSE and the resumable upload.
- **`withSession(auth, fn)`** — binds a promise of yours to the session it started in: rejects with `SessionSupersededError` if the session changed by the time it resolves.
- **`auth.restore()`** — a sign-in outside `login()` (an OAuth callback): the refresh credential becomes a new session. With JWTs, a `refresh()` that redeems another account (another `sub`) already switches on its own.

### See also

- [Routing](./routing.en.md) — declarative `<RouteGuard>`, an alternative to `AuthGuard` in the route tree
- [HTTP](./http.en.md) — `getToken: () => useAuthStore.getState().token` + `refresh: queue`
- [Push](./push.en.md) — why `unsubscribe()` releases the browser even when the backend fails
- [Error Boundary](./error-boundary.en.md) — `lazyWithRetry`'s final failure becomes a `ChunkLoadError` that the boundary catches
