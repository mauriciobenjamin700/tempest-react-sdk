# HTTP

Typed fetch layer with 401 + refresh handling, automatic JSON parsing, and upload with progress. Inspired by the `RequestHandler` from alofans-frontend, but factory-based so each app instantiates its own client.

!!! info "Why a factory instead of a global singleton?"
    Each app has its own `baseURL`, its own way to store the token, and its own logout strategy. A factory lets you create the client once, inject those dependencies, and export a ready instance — no global-state imports scattered across the code.

<!-- gallery:recipe-http -->
[![HTTP client in the gallery](assets/gallery/recipe-http.webp)](gallery.md)

*Section `recipe-http` of the [gallery](gallery.md) — run it locally to interact.*
<!-- /gallery -->

## When to use

- Every HTTP call in the app goes through `createApiClient`.
- To validate the response against a schema, combine it with `parseResponse`.
- For uploads with a progress bar, use `uploadWithProgress`.
- To retry flaky operations use `retry`; to track a job, `usePoll`.

> Editable diagram: [request-flow.drawio](./diagrams/request-flow.drawio) (open it in [draw.io](https://app.diagrams.net)).

## `createApiClient`

Create the client once (e.g. `src/services/api.ts`) and export it:

```ts
import { createApiClient } from "tempest-react-sdk";
import { useAuthStore } from "./auth-store";
import { AuthService } from "./auth-service";

export const api = createApiClient({
  baseURL: import.meta.env.VITE_API_URL,
  getToken: () => useAuthStore.getState().token,
  onUnauthorized: () => useAuthStore.getState().logout(),
  refresh: async () => {
    await AuthService.refresh(); // refresh sets a new token in the store
  },
  withCredentials: true,
  headers: { "X-Client": "web" },
});
```

Options (everything except `baseURL` is optional):

- `baseURL` — prefix for every request. **Required.** May carry a path (`https://api.example.com/api`) and may be relative (`"/api"`, resolved against the current origin). See [Base URL and prefix](#base-url-and-prefix).
- `prefix` — path segment every request is nested under, such as `"/api"`. See [Base URL and prefix](#base-url-and-prefix).
- `getToken()` — called per request; returning a string injects `Authorization: Bearer <token>`.
- `onUnauthorized(response, context)` — fired whenever the request ends up unauthorized: a 401 with no `refresh`, a `refresh()` that rejected, or a replay that came back 401 again. Use it to log out. `context` describes the attempt that came back 401 (the replay, when it was the replay); throwing `SessionSupersededError` there makes the request reject with that error. With `getSessionEpoch`, a 401 that lands **after** the epoch its attempt left under moved — with or without a token — calls neither `refresh` nor `onUnauthorized`: the request rejects with `SessionSupersededError`. That 401 belongs to the session that ended, and signing out over it would drop the account that came in next (security audit run-17 — up to 0.90.0 a standalone `createApiClient` dropped B's session over A's late 401). The epoch is read on arrival, before the hooks, so an `onUnauthorized` that signs out because of **this** 401 still leaves the caller with the 401 (#646).
- `getSessionEpoch()` — a counter that changes on every session change (sign-out, sign-in). The client reads it when each attempt leaves and hands it as `context.epoch` to `refresh` and `onUnauthorized` — which is what lets them tell a 401 from a session that already ended. It also decides the fate of a response — success or error: when the attempt left **with** a token and the counter changed before it landed, the request rejects with `SessionSupersededError` instead of resolving with the ended session's data (#609) or rejecting with its error envelope (`detail`, `code`), which would carry the previous account's data into the current one's `onError`. `createTempestAuth` sets it up for you. With `retry` on, it also stops a replay from leaving under another session — see [Built-in retries](#built-in-retries). The protection follows the bearer token: a cookie-only client (`withCredentials`, no `getToken`) sends no token, so none of these checks apply to it — the browser attaches whichever cookie is current, and the client cannot tell a signed-out request from a signed-in one.
- `refresh(context)` — when present and the request returns 401, the client awaits `refresh()` and retries the request **once**. The `context` (`RequestAuthContext`) carries `token`, the token the rejected request was sent with, and `epoch`, what `getSessionEpoch` returned at that moment — which lets the queue tell a late 401 (the token was already replaced: just replay) from a fresh one. A `refresh` that throws `SessionSupersededError` makes the request reject with that error **without** calling `onUnauthorized`: the refresh's session is over, and the current one must not be ended for it — see [Auth → Refresh in flight and account switching](./auth.en.md#refresh-in-flight-and-account-switching-sessionsupersedederror). And when the `refresh` **resolves** after the rejected request's session ended (`getSessionEpoch` moved and it had left with a token), the request rejects with `SessionSupersededError` instead of replaying: the replay would carry the credential of whoever is signed in now. That holds for a custom `refresh` that ignores the `context` too. A `refresh` that **throws** after another account signed in during it (the counter moved and the current token is neither the request's nor empty) also rejects with `SessionSupersededError`, without calling `onUnauthorized` — otherwise the previous account's 401 envelope would reach the current one's `onError`, and an `onUnauthorized` that calls `logout()` would end the new session (#657). That holds for a request sent **without** a token too: a `login(B)` during its failing `refresh` no longer lets `onUnauthorized` drop B — up to 0.92.0 the check only looked at attempts that carried a token, and a standalone `createApiClient` signed B out over the anonymous 401 (#696). When the failing refresh signed out because of this 401 (no token installed), the caller still sees the 401 (#646). Only a failing `refresh` counts as the session failing: a network failure **on the replay**, after a `refresh` that succeeded, rejects with the network error, as a first attempt would, without calling `onUnauthorized` — up to 0.91.0 it went through the same handling, and a network blip right after a refresh signed the user out (#684).
- `retry` — `true` or `RetryOptions`. **Off by default.** See [Built-in retries](#built-in-retries).
- `logger` — where the client reports every request it finished. **Off by default.** See [Request logging](#request-logging).
- `withCredentials` — send cookies on cross-origin requests (default `false`).
- `trustedOrigins` — origins besides `baseURL`'s that may receive the `getToken` credential. See [Credential scope](#credential-scope-the-token-does-not-cross-an-origin).
- `csrf` — `true` or `CsrfOptions`: echoes the `csrf_token` cookie in the `X-CSRF-Token` header on every write. **Off by default.** See [CSRF](#csrf-a-session-cookie-needs-its-pair).
- `headers` — default headers merged into every request.
- `fetcher` — alternative `fetch` implementation (default `globalThis.fetch`) — handy in tests.

Methods: `get`, `post`, `put`, `patch`, `delete`, `blob`, `arrayBuffer`, `upload`, `request`, plus `url(path, params?)`, which returns the absolute URL a request to `path` would hit — same `baseURL`, same `prefix` — without sending anything and without credentials, for what does not go through `fetch` (`EventSource`, `<img src>`, a download link). The request methods accept `RequestOptions` (`body`, `params`, and any `RequestInit` field except `body`):

```ts
// GET with query params (serialized automatically)
const users = await api.get<User[]>("/users", {
  params: { page: 1, size: 20, active: true },
});

// POST with a JSON body
const created = await api.post<User>("/users", {
  body: { name: "Ana", email: "ana@x.com" },
});

// DELETE
await api.delete<void>(`/users/${encodeIdSegment(id)}`);

// Absolute URL, nothing sent (EventSource, <img src>, a download link)
api.url("/files/report.pdf", { inline: true });
// → "<VITE_API_URL>/files/report.pdf?inline=true" — no Authorization, no token in the query
// WebSocket URL on the same server: http → ws, https → wss
api.wsUrl("/trips/42/watch");
// → "wss://<VITE_API_URL host>/trips/42/watch" when the base is https
```

`wsUrl(path, params?)` (0.84.0, #706) is `url()` with the scheme swapped — `http:` becomes `ws:`, `https:` becomes `wss:`, and host, port, `prefix` and query stay as they are. It is for [`useWebSocket`](./websocket.md), which takes a URL, not a client: a socket served next to the REST API sits under the same `baseURL`, with no second environment variable for staging to point at production. A relative `baseURL` (`"/api"`) resolves against the page. A scheme with no WebSocket counterpart (`blob:`, `data:`) throws `TypeError` at the call, instead of turning into "invalid WebSocket URL" at `new WebSocket`. The hand-written `.replace(/^http/, "ws")` got the two common cases right and let that one through.

Behavior:

- Automatic `Content-Type: application/json` (except for `FormData`).
- `Authorization: Bearer <token>` when `getToken()` returns a string.
- On a 401 with `refresh` configured: awaits `refresh()`, retries the request once. If it fails, calls `onUnauthorized` and throws `ApiError`.
- On a 401 without `refresh`: calls `onUnauthorized` and throws `ApiError`.
- 204 returns `undefined`.
- `Content-Type: application/json` in the response → `JSON.parse`; `text/*`, XML, CSV and form-urlencoded → raw text; anything else (image, PDF, octet-stream) → `Blob`. See [Binary downloads](#binary-downloads).

!!! warning "`refresh` retries only once"
    If `refresh()` runs but the retry still returns 401, the client gives up, calls `onUnauthorized` and throws. This avoids an infinite refresh loop when the session has truly expired.

    **That second 401 is the case that matters.** A `refresh()` that resolves is no proof the session is alive: the backend can hand back a token it then refuses — a revoked refresh token, a permission taken away, a race between tabs. Without `onUnauthorized` firing there, the app would sit on a store claiming "authenticated" while every request 401s, and the user would see a generic error with no way back to the login screen.

!!! warning "`onUnauthorized` should make no request"
    The hook's job is **local**: clear the store, the storage, the cache. `POST /auth/logout` belongs to the user's explicit logout, while the token is still valid — calling it from inside `onUnauthorized` sends the request with the very token the backend just refused, and it comes back 401/422.

    **A throwing hook no longer leaks.** The client awaits `onUnauthorized` and catches whatever it throws, so the caller still receives the original request's `ApiError` — before v0.48.0 the hook's throw took the place of the 401, and the console showed two errors where there was one, the second unrelated to the request that failed. With a `logger` configured, the hook's failure surfaces as a `warn` instead of vanishing.

### Dynamic id in the path: `encodeIdSegment`

Every example on this page that puts an id in the path runs it through `encodeIdSegment` — and so should your code:

```ts
import { createApiClient, encodeIdSegment } from "tempest-react-sdk";

const api = createApiClient({ baseURL: import.meta.env.VITE_API_URL });

export async function removeUser(id: string): Promise<void> {
  await api.delete<void>(`/users/${encodeIdSegment(id)}`);
}
```

The id is the part of the URL that may come from outside the app: a search param, the hash, a decoded route param, a value another user stored. Interpolated raw, `"../../admin/users"` walks the request — **with `Authorization` attached** — to another endpoint, `"7?role=admin"` injects a query string and `"7#x"` truncates the path. `encodeIdSegment` applies `encodeURIComponent` (neutralising `/`, `?`, `#` and `%`) and throws `TypeError` for `""`, `"."`, `".."`, `null` and `undefined`, which the URL parser would resolve as another path or which would become the literal segment `"null"`.

| `id`          | Path                                 |
| ------------- | ------------------------------------ |
| `42`          | `/users/42`                          |
| `"../admin"`  | `/users/..%2Fadmin`                  |
| `"7?role=x"`  | `/users/7%3Frole%3Dx`                |
| `".."`        | `TypeError`, no request              |

It is the same helper the [data provider](./data-provider.md#the-id-never-leaves-its-own-segment) applies to every id since 0.77.0 (#438), and that the code generated by `tempest gen api` uses (#499). Only values that are **not** an id — the query string — go in `params`, which the client already serialises.

!!! warning "Hand-written `ApiClient` mock: add `url` (0.80.0) and `wsUrl` (0.84.0)"
    `url(path, params?)` and later `wsUrl(path, params?)` joined the
    `ApiClient` interface as required methods. Code that uses `createApiClient` changes nothing; an object that
    **pretends** to be the client — the most common test mock — gets a type
    error until it gains the method:

    ```ts
    import { vi } from "vitest";
    import type { ApiClient } from "tempest-react-sdk";

    export const fakeApi: ApiClient = {
        request: vi.fn(),
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        patch: vi.fn(),
        delete: vi.fn(),
        blob: vi.fn(),
        arrayBuffer: vi.fn(),
        upload: vi.fn(),
        url: (path) => `https://api.example.com${path}`,
        wsUrl: (path) => `wss://api.example.com${path}`,
    };
    ```

## Binary downloads

Downloading an image, a PDF or a `.zip` **does not leave the client**: `blob()` and `arrayBuffer()` run the same path as `request()` — base URL, `Authorization`, 401 refresh, `onUnauthorized`, logging, timeout and retries — and only swap the parse for the raw body.

```ts
import { encodeIdSegment, createApiClient } from "tempest-react-sdk";

const api = createApiClient({
  baseURL: import.meta.env.VITE_API_URL,
  getToken: () => useAuthStore.getState().token,
  refresh,
});

const image = await api.blob(`/analyses/${encodeIdSegment(id)}/image`);
const url = URL.createObjectURL(image);

const weights = await api.arrayBuffer("/models/classifier.onnx");
```

Reach for `blob()` when the destination is an `<img src>`, a download or a `FormData`; reach for `arrayBuffer()` when something will read the bytes — a decoder, a hash, a `Uint8Array` fed to `onnxruntime-web`.

Errors stay typed: a 404 on a download throws `ApiError` with `status` and `detail`, like any other call.

!!! danger "Before v0.65.0 binary bodies arrived corrupted"
    `request()` decoded **every** non-JSON body with `response.text()`, which reads the bytes as UTF-8. Measured on a JPEG header — `ff d8 ff e0 00 10 4a 46 49 46` — the 10 bytes that arrived came back as 18 after the round-trip, 4 of them replaced by `U+FFFD`. The loss is irreversible: no `TextEncoder` in the caller rebuilds the original.

    That is why every app ended up with a hand-rolled `fetch` next to a configured client — re-declaring the `Authorization` header, re-implementing error handling, and **without** the 401 refresh, which is the client's reason to exist.

    Today `request()` returns a `Blob` in that case instead of broken text, and warns once in a development build pointing at `blob()`/`arrayBuffer()` — which is how the type starts matching what arrives.

## Base URL and prefix

A Tempest FastAPI service almost never sits at the root of its host: it is mounted under a `root_path`, typically `/api`. You tell the client about it in either of two equivalent ways — write the path into `baseURL`, or pass `prefix`:

```ts
// both reach https://api.example.com/api/auth/login
createApiClient({ baseURL: "https://api.example.com/api" });
createApiClient({ baseURL: "https://api.example.com", prefix: "/api" });

await api.post("/auth/login", { body: credentials });
```

!!! tip "When to prefer `prefix`"
    When the environment variable is used by more than the HTTP client — an SSE endpoint, a media host, a link you render. Keep `VITE_API_URL` a bare origin and put the prefix on the client alone; nothing else has to know about it.

The leading slash on a call-site path makes no difference — `"/auth/login"` and `"auth/login"` land in the same place:

```ts
const api = createApiClient({ baseURL: "https://api.example.com", prefix: "/api" });

await api.get("/orders"); // https://api.example.com/api/orders
await api.get("orders"); //  https://api.example.com/api/orders
```

!!! warning "This changed in v0.45.0"
    Through v0.44.0 the client resolved paths with `new URL(path, baseURL)`. Per the URL spec a path starting with `/` is absolute **against the origin**, so it silently dropped the path the `baseURL` carried: a client on `https://api.example.com/api` asking for `"/auth/login"` hit `https://api.example.com/auth/login` and 404'd on every request, with nothing in the config that looked wrong. The only way through was writing every path without its leading slash.

    If your app did that — relative paths because of the bug — nothing breaks: they still resolve identically. You can go back to writing `/auth/login` whenever you like.

The prefix is applied **at most once**. A path that already opens with it passes straight through, so call sites can migrate one at a time:

```ts
const api = createApiClient({ baseURL: "https://api.example.com", prefix: "/api" });

await api.get("/api/orders"); // https://api.example.com/api/orders — not /api/api
await api.get("/api-keys"); //  https://api.example.com/api/api-keys — compared per segment
```

Two useful escape hatches:

- **An absolute path wins over everything.** `api.get("https://cdn.example.com/file")` ignores `baseURL` and `prefix` — that is how you reach a second host (a signed upload, a CDN) without a second client.
- **A relative `baseURL`** (`"/api"`) resolves against the current origin, which is the right shape behind a dev-server proxy or a reverse proxy serving app and API from one host. Outside the browser (no `location`) it throws a `TypeError` naming the config to fix, rather than a bare `Invalid base URL`.

To build the same URL outside the client — an SSE `EventSource`, an `<img>` — the helper is exported:

```ts
import { buildApiUrl } from "tempest-react-sdk";

const stream = new EventSource(
  buildApiUrl(import.meta.env.VITE_API_URL, "/sse/events", {
    prefix: "/api",
    params: { access_token: token },
  }),
);
```

## Credential scope — the token does not cross an origin

The `path` you pass may be an **absolute URL**, and when it is, it overrides the whole `baseURL` — that is how one client reaches a second host without you building another. The price of that, up to 0.65.0, was that the destination of an authenticated request could come from a value read off the network: a pagination link, a `download_url`, a `Location` header.

Since **0.66.0** the token is bound to `baseURL`'s origin:

```ts
const api = createApiClient({
  baseURL: "https://api.example.com",
  getToken: () => useAuthStore.getState().token,
});

await api.get("/me");
// → Authorization: Bearer <token>

await api.get("https://cdn.other.com/file.json");
// → the request goes, the Authorization does not
```

The request **still goes out**. Calling another origin is not an attack — it is what the second host exists to serve. What changes is that it goes without your API's credential.

!!! tip "Declare the second host when it does need the token"
    ```ts
    const api = createApiClient({
      baseURL: "https://api.example.com",
      getToken: () => useAuthStore.getState().token,
      trustedOrigins: ["https://cdn.example.com"],
    });
    ```
    The comparison is by **origin**, so path and trailing slash are ignored: `"https://cdn.example.com"` and `"https://cdn.example.com/uploads/"` mean the same thing. Port and scheme count — `https://api.x` and `https://api.x:8443` are different origins.

In a development build, the first suppression per origin writes one console line naming the origin that went without the header and the origin the credential is bound to. Production writes nothing: the origins an app talks to are not something to print into a user's console or ship to your error tracker.

!!! info "A relative `baseURL` needs nothing here"
    Behind a dev-server proxy, `baseURL: "/api"` resolves against the document — the page's own origin. Both sides are resolved before comparing, so the check passes.

!!! info "Relative `baseURL` and `<base href>`"
    The target resolves the way `fetch`/XHR resolve it — against `document.baseURI` — and the reference against the page's own address. An injected `<base href>` changes where the request goes, but not the anchor: the request it diverts goes out without the token.

An `Authorization` **you** wrote by hand in a **call's** `headers` is never touched: the scope governs the header derived from `getToken` and the client's static `headers`.

### What else follows the scope (0.82.0)

Since **0.82.0** the token's scope also governs:

- **The client's static `headers`.** An `X-Api-Key` declared in `createApiClient({ headers })` is as much a credential as the bearer, so it only goes to `baseURL`'s origin and the `trustedOrigins`. The `headers` you pass on one call still go wherever that call goes — you wrote them for that URL.
- **The `401` cycle.** A `401` from an origin outside the scope answers a request that never carried this session's credential, so it says nothing about it: it is thrown as a `TempestApiError` **without** calling `refresh` or `onUnauthorized`. Before, any host answering `401` spent a refresh and ended the user's session.
- **A target that does not parse.** `isTrustedCredentialTarget` refuses (`false`) a malformed URL and an opaque origin (`data:`, `file:`). It used to return `true`, and a custom `fetcher` that accepted the string received the token.

```ts
const api = createApiClient({
  baseURL: "https://api.example.com",
  headers: { "X-Api-Key": key },
  getToken: () => useAuthStore.getState().token,
  onUnauthorized: () => useAuthStore.getState().logout(),
});

await api.get("https://cdn.other.com/file.json");
// → no Authorization and no X-Api-Key; a 401 from here does not call logout()
```

!!! info "Cross-origin redirects: what the browser strips and what the SDK holds back (0.82.0)"
    The scope looks at the **initial** URL; where a redirect leads is the browser's call. Measured in Chrome 150 (Playwright's Chromium and stable Google Chrome), with `fetch` and with XHR, on `301`, `302`, `303`, `307` and `308` from one origin to another: `Authorization` **does not reach** the destination. caniuse and MDN still list Chrome as unsupported — their data is stale; Firefox 111+ and Safari 16.1+ are listed as supported. On a **same-origin** redirect the header still goes, which is what keeps FastAPI's trailing-slash `307` working.

    The browser strips only `Authorization`. An `X-Api-Key` in the client's static `headers` crossed the same redirect and reached the other host — measured in both cases above. So since **0.82.0**, an in-scope request carrying the static `headers` goes out with `redirect: "manual"`, and a redirect in response becomes a `TempestApiError` with `code: "REDIRECT_REFUSED"` instead of being followed. Following the same-origin one by hand is not possible: in a browser, the stopped redirect is an `opaqueredirect` response, with status `0` and an unreadable `Location` (measured).

    ```ts
    const api = createApiClient({
      baseURL: "https://api.example.com",
      headers: { "X-Api-Key": key },
    });

    await api.post("/items", { body }); // FastAPI answers 307 → /items/
    // → TempestApiError { status: 0, code: "REDIRECT_REFUSED" }

    await api.post("/items/", { body }); // ✅ call the final URL
    await api.post("/items", { body, redirect: "follow" }); // ✅ or follow on purpose
    ```

    A `redirect` passed on the call always wins. A client with only `getToken` and no static `headers` follows redirects as before.

    `X-CSRF-Token` also crosses a redirect to another origin, and is left out on purpose: it goes on every `POST` of a cookie session, which is exactly the trailing-slash `307` case, and on its own it authenticates nothing — using it takes the victim's cookie and a custom header your API's CORS does not allow from another origin.

    The uploads' XHR (`uploadWithProgress`, `createResumableUpload`) has no `redirect` mode: it always follows. The `Authorization` it carries is stripped by the browser just as with `fetch` (measured); the rest is not. `createResumableUpload` switches to `fetch` when there are static `headers` ([Resumable upload](./resumable-upload.en.md)); `uploadWithProgress` refuses an answer from another origin and has `redirect: "error"`, the default with static `headers` and no `onProgress` since 0.84.0 — see [Redirects in `uploadWithProgress`](#redirects-in-uploadwithprogress-0830).

The predicate itself is exported, for when you build the request yourself:

```ts
import { isTrustedCredentialTarget } from "tempest-react-sdk";

isTrustedCredentialTarget("https://api.example.com/me", "https://api.example.com");
// true
isTrustedCredentialTarget("https://cdn.other.com/u/1", "https://api.example.com");
// false
```

### Per-request policy

Three `RequestOptions` fields decide auth and retry for one call, with no second client:

- `skipAuth` — goes without `Authorization` **and** never enters the refresh cycle. This is what login and refresh need: a route that must not carry the token it is about to obtain, and whose own 401 must not call `refresh()` again — which would recurse.
- `skipAuthRetry` — goes authenticated, but a 401 surfaces instead of triggering refresh-and-replay. For a token probe, or a background poll that should not fight for the refresh lock.
- `retry` — replaces the client's policy for this call. `false` turns it off on a client that has it; `true` or `RetryOptions` turns it on for one that does not.

```ts
const api = createApiClient({ baseURL, getToken, refresh, retry: true });

await api.post("/auth/login", { body: credentials, skipAuth: true });
await api.get("/heavy-report", { retry: false });
```

!!! note "Replaces, does not merge"
    `options.retry` swaps `config.retry` out entirely. Merging would silently combine two `shouldRetry` functions that were each written to be complete.

## CSRF — a session cookie needs its pair

`Authorization: Bearer` is immune to CSRF because the browser **never** attaches that header on its own: a page on another site can fire a `POST` at your API, but it goes out without a credential. A cookie is the opposite. With the session (or the refresh token) in an `httpOnly` cookie — the mode `withCredentials: true` exists to serve — the browser sends the cookie along with a request **another** site triggered.

Up to 0.67.0 the SDK shipped no piece of that defense. Since **0.68.0** it is an option:

```ts
import { createApiClient } from "tempest-react-sdk";

export const api = createApiClient({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
  csrf: true,
});

await api.post("/orders", { body: { item: 1 } });
// → X-CSRF-Token: <value of the csrf_token cookie>

await api.get("/orders");
// → no X-CSRF-Token
```

This is the **double-submit cookie** pattern: the server sets a cookie that is deliberately **not** `HttpOnly`, the client reads it and echoes the value in a header, and the server rejects a write whose header does not match the cookie. The other site can make the browser *send* the cookie, but cannot *read* it — so it cannot write the header.

The defaults are those of `tempest-fastapi-sdk`'s `CSRFMiddleware` — cookie `csrf_token`, header `X-CSRF-Token` — so `csrf: true` works against it with no configuration on either side. Both names are exported as `DEFAULT_CSRF_COOKIE_NAME` and `DEFAULT_CSRF_HEADER_NAME`.

The rules, each one a test:

| Rule | Why |
| --- | --- |
| Without `csrf`, no request changes | the option is new; not turning it on costs nothing |
| Sent on `POST`/`PUT`/`PATCH`/`DELETE` and any non-safe method | a **deny** list (`GET`, `HEAD`, `OPTIONS`, `TRACE`): a custom method is a write until proven otherwise |
| Never sent on `GET`/`HEAD`/`OPTIONS`/`TRACE` | a read does not change state, and a token in a `GET` only ends up in logs and caches |
| Never crosses an origin | same scope as the bearer token — `baseURL` plus `trustedOrigins`. A CSRF token handed to a third party is a token that third party can replay |
| Sent on `skipAuth` requests | login and refresh go out with `skipAuth`, and they are exactly the writes a session cookie exposes |
| A CSRF header of yours is never replaced | in any casing: `"x-csrf-token"` next to `"X-CSRF-Token"` would reach `fetch` as `"a, b"` |
| The cookie is read on every request | a server that rotates the cookie is followed with no capture step — the browser's cookie jar is the store |

!!! info "Rotation without a response header, on purpose"
    There is no "read the token from a response header" mode. It would depend on `Access-Control-Expose-Headers` on the backend, and a missing expose header fails silently: the token never rotates and the **second** write comes back `403`. Reading the cookie per request, the replay after a `refresh()` already carries the new value.

In a development build, two situations write **one** console line: the header withheld because it was going to another origin (the same message as for `Authorization`), and `csrf` on with no token to send — a cookie that does not exist, was issued `HttpOnly`, or for a domain this page cannot read. The request goes out anyway, because the SDK cannot know whether that route is guarded (the middleware usually has `exclude_paths`); when it is, the symptom is a `403 CSRF_VALIDATION_FAILED`, and the console line says why.

### Another name, or the token from somewhere else

```ts
import { createApiClient } from "tempest-react-sdk";

const api = createApiClient({
  baseURL: "https://api.example.com",
  withCredentials: true,
  csrf: {
    cookieName: "XSRF-TOKEN",
    headerName: "X-XSRF-TOKEN",
  },
});

let tokenInMemory: string | null = null;
const other = createApiClient({
  baseURL: "https://api.other-site.com",
  withCredentials: true,
  csrf: { getToken: () => tokenInMemory },
});
```

`getToken` is for what the cookie cannot serve: an API on another **site**, whose cookie this page's `document.cookie` cannot see, or a backend that hands the token out in a response body.

!!! tip "The cookie's `SameSite` does not make this optional"
    `tempest-fastapi-sdk` defaults to `AUTH_COOKIE_SAMESITE=lax`, and `Lax` already blocks a `POST` from **another site**. It does not block what is *same-site* but another origin — a sibling subdomain (`blog.example.com` → `api.example.com`) — and an SPA on another site needs `SameSite=None`, which blocks nothing. Those two cases are what the pair is for.

### What the backend needs

1. Mount `CSRFMiddleware` (it compares cookie × header on every write).
2. **Issue the cookie before the first write**: `make_csrf_token_dependency()` on a `GET` route the app calls at boot — login is a write too.
3. Do not issue the cookie `HttpOnly` (`make_csrf_token_dependency` already does not).

The backend recipe is `tempest-fastapi-sdk`'s [Security](https://mauriciobenjamin700.github.io/tempest-fastapi-sdk/en/recipes/security/).

### The other request paths

`createTempestAuth({ csrf })`, `uploadWithProgress({ csrf })` and `createResumableUpload({ csrf })` take the same option and follow the same rule — in tus, the token goes on the creation `POST`, every `PATCH` and the discarding `DELETE`, never on the offset `HEAD`. For a request you build by hand, the rule is exported:

```ts
import { csrfHeaders } from "tempest-react-sdk";

const url = "https://api.example.com/reports";
await fetch(url, {
  method: "POST",
  credentials: "include",
  headers: csrfHeaders({ method: "POST", url, reference: "https://api.example.com", csrf: true }),
});
```

## Request logging

The client writes to no console of its own. Pass a `logger` and every finished attempt becomes one line:

```ts
import { createApiClient, createLogger } from "tempest-react-sdk";

const log = createLogger({ level: import.meta.env.DEV ? "debug" : "warn" });

export const api = createApiClient({
  baseURL: import.meta.env.VITE_API_URL,
  logger: log.child("http"),
});

await api.get("/orders");
// [http] GET /orders → 200  { requestId: "8f2c…", status: 200, ms: 143 }
```

What comes out:

| Event | Level | Line |
| --- | --- | --- |
| Response under 400 | `debug` | `GET /orders → 200` |
| Response 400 or above | `warn` | `GET /admin → 403` |
| Request that got no response | `warn` | `GET /orders → no response` (the context carries the `error`) |
| `onUnauthorized` firing | `warn` | `unauthorized — calling onUnauthorized` |
| `onUnauthorized` throwing | `warn` | `onUnauthorized threw — keeping the original response error` (the context carries the `error`) |

Each line's context carries `requestId`, `status` and the elapsed `ms`. It is **one line per attempt**, so the replay after a `refresh` and every retry show up — that is how you read "401, refreshed, 200" off the log.

!!! info "It is `logger`, not `debug: true`"
    A boolean flag would be a single switch for the whole SDK: all or nothing, always on `console`, and the strings would sit in the bundle even when it is off. With `logger` the **level** lives in the logger (`createLogger({ level })`), the **destination** lives in the sink (console in dev, Sentry in production, an array in a test) and the **scope** lives in the namespace — `log.child("http")` keeps two clients in the same app apart.

    Any object with `debug` and `warn` works (the exported type is `ApiClientLogger`), so it does not have to be the SDK logger.

!!! warning "What the log never carries"
    Body, headers and query string are left out on purpose: `Authorization` is a bearer token, a login body is a password, and an `access_token` query param would end up written to the sink alongside. What is logged is the method, the path and the numbers.

    The path is cut at the first `?` or `#`, and an absolute URL loses its `user:password@`. So a query written straight into the path disappears from the log just like one from `params`, and a presigned URL shows up without its signature:

    ```ts
    import { createApiClient, createLogger } from "tempest-react-sdk";

    const api = createApiClient({
      baseURL: "https://api.example.com",
      logger: createLogger({ level: "debug" }).child("http"),
    });

    await api.get("/files?access_token=abc");
    // [http] GET /files → 200
    await api.put("https://cdn.example.com/b/a.png?X-Amz-Signature=xyz", { body: { a: 1 } });
    // [http] PUT https://cdn.example.com/b/a.png → 200
    ```

    The request itself still goes out with the full URL — only the log line is trimmed. Before 0.81.0 (#526) the path's query reached the sink verbatim.

    If you need the payload to debug, wrap the `fetcher` in your app — then logging a secret is your call, explicitly, and it does not reach production by accident.

## Built-in retries

`retry` turns on automatic replays inside the client itself, using the same exponential backoff as the standalone `retry()` helper:

```ts
const api = createApiClient({
  baseURL: import.meta.env.VITE_API_URL,
  retry: true, // built-in policy
});

const users = await api.get<User[]>("/users"); // replays itself on a 503
```

**It ships off**, and turning it on is not required: without `retry`, the client fails on the first attempt, exactly as before.

The built-in policy is conservative on purpose:

| Replays | Does not replay |
| ------- | --------------- |
| `GET`, `HEAD`, `OPTIONS` | `POST`, `PUT`, `PATCH`, `DELETE` |
| Network failure (status `0`), `408`, `425`, `429`, any `5xx` | `400`, `401`, `403`, `404`, `422` — any other `4xx` |

!!! danger "Writes never replay on their own"
    A replayed `POST` can charge twice, create two orders, fire two webhooks. `PUT` and `DELETE` are idempotent on paper, but a backend that logs or bills per call still sees two — so they stay out as well.

    To replay a write, make it idempotent with [`generateIdempotencyKey`](#generateidempotencykey) and pass your own `shouldRetry`:

    ```ts
    const key = generateIdempotencyKey(); // once, outside the loop

    const api = createApiClient({
      baseURL,
      headers: { "Idempotency-Key": key },
      retry: { shouldRetry: (error) => isApiError(error) && error.status >= 500 },
    });
    ```

    Your `shouldRetry` **replaces the whole policy**, method check included — that is the escape hatch.

Replaying a `400` or a `403` cannot fix a bad payload or a permission the user does not have; it only spends their time before showing the same error. That is why the cut is by status rather than "any thrown error".

Worth knowing:

- A retry wraps the **whole** request, refresh included. One attempt that spends the full 401 → refresh → replay cycle counts as a single attempt.
- **A replay does not switch accounts.** With `getSessionEpoch` (the `auth.api` of `createTempestAuth` already has it), the session of the first attempt is the request's session. When, during the backoff, that session ended (`logout()`, with or without the following `login()`) or the replay would leave with a token the first attempt never had (a `login()` in the middle of a request sent signed out), the replay is **not sent** and the request rejects with `SessionSupersededError`. Before the fix (#643), A's replay left with B's bearer and resolved into the continuation A started — and, under a `shouldRetry` that replays writes, A's `POST` ran in B's account. A `skipAuth` request, or one signed out on both ends, carries no account and keeps retrying. The 401 cycle has another rule for a signed-out request — it replays with the token of a `login()` already in flight — and why is in [Auth → Signed-out request and a `login()` in the middle](./auth.en.md#signed-out-request-and-a-login-in-the-middle-when-the-replay-gains-a-token). A `SessionSupersededError` is never replayed, whatever `shouldRetry` says.
- Each attempt carries its own `X-Request-ID`, so the backend can tell the attempts apart in its logs.
- `Retry-After` (on `429`/`503`) is honoured and overrides the backoff for that attempt.
- `retry: true` makes **3 attempts in total** (the first + 2 replays). `retry: { retries: N }` makes `N` in total, and `retries: 0` makes just one — see [what `retries` counts](#what-retries-counts).
## Timeout and cancellation

The client abandons a request after **15 s** by default, and after **5 min** when the body is `FormData`.

```ts
const api = createApiClient({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: 15_000, // default
  uploadTimeout: 300_000, // default, applied when the body is FormData
});

// Per-call override, for the endpoint that fits neither default.
const report = await api.get("/heavy-report", { timeout: 60_000 });

// `null` turns it off — for a stream or a long poll.
const stream = await api.get("/events", { timeout: null });
```

!!! danger "Before this there was no timeout at all"
    A TCP connection that dies without a FIN **never answers**: the browser holds
    the request for minutes, or forever. With no floor, the symptom is a spinner
    that never resolves, on exactly the bad network an offline-first SDK exists to
    survive.

!!! tip "Why uploads get their own timeout"
    A binary upload is not a slow request, it is a different kind of request. A
    single timeout forces a choice between short enough to protect a normal call
    and long enough to finish a file — and 15 s cuts the upload mid-body, which
    the server then has to interpret as a truncated payload.

    Detection is the body being `FormData`, the same test that already decides the
    `Content-Type`.

### A timeout becomes `status: 0`; an abort stays an abort

A timeout arrives as an `ApiError` with `status: 0` — the shape the client already used for "never reached the server". That is not an implementation detail: it is what lets the retry policy replay a timeout with **no special case**, since `isRetriableStatus(0)` is `true`.

An abort **you** asked for propagates as a `DOMException`, and is therefore never retried — the built-in `shouldRetry` requires a `TempestApiError`.

```ts
const controller = new AbortController();
const pending = api.get("/slow", { signal: controller.signal });
controller.abort(); // rejects with DOMException, no retry
```

!!! check "`signal` always worked — it just was not documented"
    `RequestOptions` extends `Omit<RequestInit, "body">`, so `signal` has always
    been accepted and forwarded to `fetch`. Nobody could discover that: it did not
    appear on the interface and was in no doc. It is now declared explicitly,
    which is redundant for the compiler and not for the reader.

    The case this unlocks is react-query: pass the `signal` the `queryFn` receives
    and the request is cancelled on unmount and on refetch.

    ```tsx
    useQuery({
      queryKey: ["orders"],
      queryFn: ({ signal }) => api.get("/orders", { signal }),
    });
    ```

- Need retries on one specific call rather than the whole client? The [`retry`](#retry-exponential-backoff) helper is still there, and now uses the **same** status classification.

## `parseResponse`

Validates the payload with zod. In a **development build** it shows exactly which field diverged (contract drift), raw payload included. In **any other build**, a generic message — internal structure and the response body never reach the user's screen or your error tracker.

```ts
import { parseResponse } from "tempest-react-sdk";
import { z } from "zod";
import { api } from "./api";

const userSchema = z.object({ id: z.string(), name: z.string() });

const raw = await api.get<unknown>("/users/me");
const user = parseResponse(userSchema, raw, "GET /users/me");
// user: { id: string; name: string } — typed from the schema
```

!!! tip "The 3rd argument is the context"
    Always pass a label like `"GET /users/me"`. It shows up in the dev error message and makes it trivial to pinpoint which endpoint broke the contract.

!!! check "In a Vite app the report turns itself on — measured"
    This page claimed the opposite until 2026-09-07: that Vite substitutes
    **neither half** of `process.env.NODE_ENV`, leaving the report unreachable
    under `vite dev` without `setDevBuild`. Measured in a probe app with the SDK
    installed both ways (a packed tarball, which Vite pre-bundles, and a `file:`
    link, which it does not), reading back the module the dev server actually
    **served**:

    | Vite | `vite dev` | `vite build` |
    | --- | --- | --- |
    | 5.4.21, 6.4.3, 7.3.6 | became `true` | became `false` |
    | 8.2.2 | `"development" !== "production"` | became `false` |

    So the SDK's `isDevBuild()` answers correctly in Vite on its own, in
    development and in production. The wrong belief survived releases because the
    expression is **not** substituted in a browser console — which is exactly
    where it is natural to go and check.

!!! warning "Where `setDevBuild` is still needed"
    In what no bundler compiles, and in what nobody configures:

    - code no bundler transformed — a service worker registered as a file of its
      own, a plain `<script type="module">`. There the read really does throw
      (`process` does not exist at runtime) and the SDK answers `false`;
    - a staging or QA build that **forgets** to set `NODE_ENV=production`: the
      automatic detection answers `true` and `parseResponse` embeds
      `JSON.stringify(raw)` in a message a real user sees. `setDevBuild(false)`
      closes that;
    - a test that wants the other branch, and restores it with
      `setDevBuild(undefined)` on the way out.

    ```ts
    import { setDevBuild } from "tempest-react-sdk";

    setDevBuild(false); // staging talking to real data
    ```

!!! note "Why the SDK does not read `import.meta.env.DEV` itself"
    Because Vite would substitute that expression while compiling **the
    package**, and the published artifact would carry the constant forever —
    every guard behind it becoming dead code no app could switch back on. That is
    why the override is a parameter rather than a cleverer detection.

    The default when the read throws is `false` on purpose: the report embeds
    `JSON.stringify(raw)`, the whole response body. Guessing `true` in a context
    that cannot prove it would leak a payload into a production error string —
    silence is the safe default.

!!! warning "The automatic detection compares against `production`, not `development`"
    The check is `NODE_ENV !== "production"`, not a list of known dev names. A staging or QA build that forgets to set `NODE_ENV=production` lands on the development side — and the error message then carries `JSON.stringify(raw)`, the whole response body. If that build talks to real data, set `NODE_ENV=production` on it.

## `uploadWithProgress`

`fetch` does not report upload progress in the browser — this helper uses `XMLHttpRequest` underneath, keeping the same error contract as `createApiClient` (throws `ApiError`).

```tsx
import { useState } from "react";
import { uploadWithProgress } from "tempest-react-sdk";
import { useAuthStore } from "./auth-store";

export function AvatarUpload() {
  const [progress, setProgress] = useState(0);

  async function handleFile(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const controller = new AbortController();

    const result = await uploadWithProgress<{ url: string }>({
      url: `${import.meta.env.VITE_API_URL}/uploads`,
      method: "POST",
      body: formData,
      getToken: () => useAuthStore.getState().token,
      onProgress: ({ fraction }) => fraction !== null && setProgress(Math.round(fraction * 100)),
      signal: controller.signal,
    });

    console.log("Final URL:", result.url);
  }

  return (
    <label>
      <input type="file" onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
      <progress value={progress} max={100} />
    </label>
  );
}
```

`onProgress` receives `{ loaded, total, fraction, lengthComputable }`. `fraction` is `null` when the total size is unknown. Aborting via `signal` rejects with `DOMException("Aborted")`.

!!! tip "`credentialOrigin` when the API lives on another origin"
    This helper has no `baseURL` to infer a scope from, so since **0.82.0** the default scope is the **page's own origin** (`location.origin`): `Authorization` goes to a relative or same-origin `url`, and to no other. An API on another origin — or a storage host that needs the token — declares itself:

    ```ts
    await uploadWithProgress({
      url: signedUrlTheApiReturned,
      body: form,
      getToken: () => auth.getToken(),
      credentialOrigin: import.meta.env.VITE_API_URL,
      trustedOrigins: ["https://storage.example.com"],
    });
    ```

    Up to 0.81.0, without `credentialOrigin` the header went wherever `url` pointed — including a signed URL that came from a response body. The `csrf` option follows exactly the same scope. The `headers` you pass here belong to the call and go to its `url`.

### The answer belongs to the session that sent it (0.88.0)

An upload takes time — and the session can change while it goes up. The answer that arrives after `logout()` + `login(B)` is **A's**: the URL of A's file, or A's error envelope. Up to 0.87.0 it resolved (or rejected with A's `TempestApiError`) in B's continuation: the `onSuccess` stored A's URL in B's cache (#642). Since **0.88.0**, an upload sent with a `getToken` token whose session changed before the answer arrived rejects with `SessionSupersededError`, success or error alike — the contract [`createApiClient`](#createapiclient) applies with `getSessionEpoch` (#609).

With `createTempestAuth`, pass `auth.getToken` **itself**: the upload reads the preset's session from it, with no extra option. A wrapper (`() => auth.getToken()`) is another function and carries no session — pass `sessionKey: auth.sessionKey` along; in a development build, the wrapper without `sessionKey` logs a `console.warn` (once per getter, #657). Outside the preset, `sessionKey` takes any getter that changes when the session changes and stays put while the token rotates (the user's id, for instance):

```ts
import { SessionSupersededError, createTempestAuth, uploadWithProgress } from "tempest-react-sdk";

export const auth = createTempestAuth({ baseURL: "https://api.example.com" });

export async function sendAvatar(file: File): Promise<string | null> {
  try {
    const { url } = await uploadWithProgress<{ url: string }>({
      url: "/api/avatar",
      body: file,
      getToken: auth.getToken,
    });
    return url;
  } catch (error) {
    if (error instanceof SessionSupersededError) return null;
    throw error;
  }
}
```

`SessionSupersededError` is an abort, not a failure: `isAbortLikeError` recognises it, `describeApiError` returns `""` for it and the SDK's components show nothing — see [An abort is not an error](#an-abort-is-not-an-error-isabortlikeerror). An upload sent **without** a token says nothing about any account and still resolves; a token refresh during the upload does not change the session and resolves too.

Measured in `src/http/upload-with-progress.session.test.ts` (`npx vitest run src/http/upload-with-progress.session.test.ts`): on `main` b3b9337, 10 of the 16 cases failed — on both transports (XHR and `redirect: "error"`), A's answer after the switch resolved with `{ url: "/files/of-A" }` or rejected with A's envelope.

### Redirects in `uploadWithProgress` (0.83.0)

An `XMLHttpRequest` follows every redirect, and there is no option to stop it. Measured in Chrome 150 (#570) with `uploadWithProgress` bundled by esbuild: page and `url` on `127.0.0.1:5470`, which answers `301`/`302`/`303`/`307`/`308` towards `localhost:5471`, which echoes the headers with CORS. On all five codes the other host received the `X-Api-Key` from `headers` and the SDK's `X-CSRF-Token` — and, on `307`/`308`, the whole body (2048 B). Only `Authorization` was stripped by the browser. And the upload **resolved** with the other host's answer, as if it were your API's.

Re-measured on 14/11/2026 in Playwright's three engines, now against 0.83.0's `dist/` (`npm run build`, `dist/http/upload-with-progress.js` imported by the page): same setup, on `127.0.0.1:5540` → `localhost:5541`, with `X-Api-Key` in `headers`, `getToken` and `csrf: true`. Chromium 153, Firefox 155 and WebKit 26.6 behave the same: by default, all five codes carried `X-Api-Key` and `X-CSRF-Token` to the other host (and the 2048 B on `307`/`308`), none carried `Authorization`, and all five rejected with `REDIRECT_REFUSED`; with `redirect: "error"`, **0** requests to the other host in all 15 cases. It is not a Chrome quirk: it is XHR.

What you can do depends on what you need:

| | `redirect: "follow"` | `redirect: "error"` |
| --- | --- | --- |
| Transport | XHR | `fetch` with `redirect: "manual"` |
| Progress | byte by byte | once, when the server confirms the whole body |
| Redirect to another origin | followed; the `headers` get there | refused before leaving — **0** requests to the other host on the 5 codes (measured) |
| Answer from another origin | rejects with `REDIRECT_REFUSED` (since 0.83.0; it used to resolve with it) | cannot happen |
| Same-origin redirect (trailing-slash `307`) | followed | rejects with `REDIRECT_REFUSED` |

Progress and refusing redirects together do not exist in the browser: a streamed `fetch` body would report progress, but Chrome refuses streaming over HTTP/1.1 (`TypeError: Failed to fetch`, measured) and Firefox and Safari do not support it. So a caller that asks for progress stays on XHR — progress is why this helper exists — and the SDK guarantees what it can: the other host's answer never becomes the result, so it cannot hand the app a URL to store.

#### The default picks by `onProgress` (0.84.0)

With no `redirect` on the call, the helper decides:

| Static `headers` | `onProgress` | Default |
| --- | --- | --- |
| any besides `Authorization`, `X-Request-ID`, `Content-Type` and `X-CSRF-Token` | no | `"error"` |
| any besides those | yes | `"follow"` |
| none, or only those | any | `"follow"` |

XHR buys only progress, and the leak is its price. A caller that asked for no progress paid that price for nothing, so its static `headers` get the treatment `createApiClient` (#560) and `createResumableUpload` (#568) already gave theirs. `X-CSRF-Token` is exempt for `createApiClient`'s reason: it rides on every `POST` of a cookie session, which is exactly the trailing-slash `307` case, and on its own it authenticates nothing. Measured on this branch's `dist/`, in the same setup as above, with `X-Api-Key` and no `onProgress`: **0** requests to the other host on the 5 codes, in Chromium 153, Firefox 155 and WebKit 26.6, all rejecting with `REDIRECT_REFUSED`; with `onProgress`, the previous behaviour (header there, answer refused).

!!! warning "Breaking: trailing-slash `307` with static `headers` and no `onProgress`"
    In that combination, a **same-origin** redirect — the `307` FastAPI answers for `/api/reports` → `/api/reports/` — now rejects with `REDIRECT_REFUSED`: the browser hands the stopped redirect back as an opaque response, with no readable `Location`, and it cannot be told apart from one to another host. Fix the URL (with the trailing slash), or follow on purpose with `redirect: "follow"`. A `redirect` passed on the call always wins.

When `headers` carry a credential, the server behind `url` could redirect and you **do** want progress, trade the progress for the guarantee explicitly:

```ts
import { uploadWithProgress } from "tempest-react-sdk";

export async function sendReport(
  file: File,
  apiKey: string,
  onDone: (fraction: number | null) => void,
): Promise<unknown> {
  return uploadWithProgress({
    url: "/api/reports/",
    body: file,
    headers: { "X-Api-Key": apiKey },
    onProgress: (event) => onDone(event.fraction),
    redirect: "error",
  });
}
```

A user's credential is better sent through `getToken`: the browser strips `Authorization` on a cross-origin redirect, and `"follow"` with progress stays safe for it.

## Direct upload with a ceiling — `uploadPresignedPost`

Sending the file **straight to storage** (S3/MinIO) takes the upload off the
API's path. A pre-signed `PUT` does that, but **does not limit size**: anyone
holding the URL can send 5 GB. The pre-signed `POST` of `tempest-fastapi-sdk`
**0.331.0** carries a signed policy with a ceiling (`max_bytes`), type and key —
and storage refuses whatever falls outside it.

Your service's route hands out the form — on the backend it comes from `SubjectObjectStorage.presign_post(...)` or `presigned_post_policy(...)` ([`tempest-fastapi-sdk` recipe](https://mauriciobenjamin700.github.io/tempest-fastapi-sdk/en/recipes/subject-data/), section "Cap enforced by the store itself"):

```json
{ "url": "https://storage.example.com/bucket", "fields": { "key": "...", "Content-Type": "image/jpeg", "policy": "...", "x-amz-signature": "..." }, "max_bytes": 5242880 }
```

And the front end sends it:

```tsx
import { useState } from "react";
import { createApiClient, describeApiError, uploadPresignedPost } from "tempest-react-sdk";
import type { PresignedPost } from "tempest-react-sdk";

const api = createApiClient({ baseURL: "https://api.example.com", getToken: () => null });

export function AvatarUpload() {
    const [progress, setProgress] = useState(0);
    const [error, setError] = useState<string | null>(null);

    async function send(file: File) {
        setError(null);
        try {
            const form = await api.post<PresignedPost>("/avatars/upload-form");
            await uploadPresignedPost(form, file, {
                onProgress: ({ fraction }) => fraction !== null && setProgress(fraction),
            });
        } catch (e) {
            setError(
                describeApiError(e, "Could not upload.", {
                    codes: {
                        FILE_TOO_LARGE: "The image is over 5 MB.",
                        SIGNED_URL_EXPIRED: "The link expired. Try again.",
                    },
                }),
            );
        }
    }

    return (
        <label>
            <input type="file" onChange={(e) => e.target.files?.[0] && send(e.target.files[0])} />
            <progress value={progress} max={1} />
            {error && <p role="alert">{error}</p>}
        </label>
    );
}
```

What the user sees:

- picks a 6 MB photo → **"The image is over 5 MB."** right away, and no request leaves for storage;
- leaves the screen idle past the policy's lifetime and sends → **"The link expired. Try again."** (S3's `403` became `SIGNED_URL_EXPIRED`);
- sends a 2 MB photo → the bar reaches 100% and the promise resolves (S3's `204`).

What the helper guarantees:

- **A form in the S3 shape**: every `fields` entry in order and the file **last**, in the `file` part — S3 ignores whatever follows the file.
- **No credential goes along**: no `Authorization`, no `X-CSRF-Token`, no `X-Request-ID`, no cookie. The `url` is the storage host, outside the API's origin, and the signature in `fields` is the whole authorization. Without custom headers the request does not depend on a CORS preflight either.
- **A file above `max_bytes` is refused before it leaves**, with the same `413 FILE_TOO_LARGE` the server would answer — without spending the upload.
- **One error, whichever backend answered.** The service switches between S3 and local storage through settings, so the front end cannot know which one responded:

| Storage response | `TempestApiError` |
| --- | --- |
| S3 `400` XML `EntityTooLarge` · local `413 FILE_TOO_LARGE` | `413`, `code: "FILE_TOO_LARGE"` |
| S3 `400` XML `EntityTooSmall` · local `400 FILE_TOO_SMALL` | `400`, `code: "FILE_TOO_SMALL"` |
| S3 `403` XML `AccessDenied` (policy condition) · local `403 SIGNED_URL_INVALID` | `403`, `code: "SIGNED_URL_INVALID"` |
| S3 `403` XML `AccessDenied` "Policy expired" · local `403 SIGNED_URL_EXPIRED` | `403`, `code: "SIGNED_URL_EXPIRED"` |
| S3 `204` with no body | success |

!!! info "Where the table comes from"
    The S3 responses were measured against MinIO `RELEASE.2025-04-22T22-12-26Z`,
    posting from Chrome on another origin: the XML error body is readable (MinIO
    sends CORS headers on errors), and an expired policy and a broken condition
    are both `AccessDenied` — only the message tells them apart. An S3 code not in
    the table (`NoSuchBucket`, …) arrives as `code`, with its `Message` in `detail`.

!!! warning "A pre-signed `PUT` does not limit size"
    If the file has a ceiling, use the `POST`. A pre-signed `PUT` accepts any
    size; checking in the front end is convenience, not a guarantee.

!!! tip "Compress first"
    Large image? Compress it before sending ([Images](./imaging.md)) — the ceiling
    is checked against the `Blob` you pass.

## `retry` — exponential backoff

Re-runs an async factory with increasing delays (`initialDelay` doubling each attempt, capped by `maxDelay`):

```ts
import { retry } from "tempest-react-sdk";
import { api } from "./api";
import type { ApiError } from "tempest-react-sdk";

const data = await retry(() => api.get("/flaky-endpoint"), {
  retries: 5, // 5 attempts in total: the first + 4 replays
  initialDelay: 300,
  maxDelay: 10_000,
  // Do not retry client errors (4xx) — only transient failures
  shouldRetry: (error) => (error as ApiError).status >= 500,
  onRetry: ({ attempt, delay }) => console.warn(`Attempt ${attempt} in ${delay}ms`),
});
```

### What `retries` counts

`retries` is the **total number of attempts**, the first one included — not the number of replays after it. The default is `3`: one call and up to two replays.

| `retries` | Attempts |
| --------- | -------- |
| omitted or `NaN` | 3 |
| `5` | 5 |
| `1` | 1 |
| `0` or negative | 1 |
| `2.5` | 2 (rounded down) |

The first attempt **always** runs: `retries: 0` turns replaying off, and the promise rejects with that attempt's error.

??? info "Why a total, and not replays"
    The name suggests "replays", but every surface that forwards the value has always counted totals: `createApiClient`'s `retry` option, `createResumableUpload` ("5 attempts") and `lazyWithRetry`'s `retries`. Switching to replays would add one request to every caller that passes a number — and no change of default can hide that. Up to 0.77.0, `retries: 0` (and any negative value) never called the factory and rejected with `undefined` (#486).

!!! note "The default already avoids retrying what won't improve"
    You do **not** need the `shouldRetry` in the example above. Without it, the
    default replays anything with no API-error shape — a transport failure has no
    status to judge — and, for the ones that do, only the statuses
    `isRetriableStatus` accepts: a network failure (`0`), `408`, `425`, `429` and
    any `5xx`. A 403 or 422 fails on the first try.

!!! tip "`isRetriableStatus` — the policy, reusable"
    The list is exported, so your own `shouldRetry` extends the policy instead of
    reimplementing it:

    ```ts
    import { isApiError, isRetriableStatus, retry } from "tempest-react-sdk";

    const data = await retry(() => api.post("/import", { body }), {
      shouldRetry: (error) =>
        isApiError(error) &&
        (isRetriableStatus(error.status) || error.code === "IMPORT_LOCKED"),
    });
    ```

    It is the **single** owner of that decision: the client, the query default and
    this helper all read from it. There were three lists, and the query one was
    missing `425` — the same `425 Too Early` was replayed through one path and not
    the other.

## `usePoll` — polling with overlap guard

Calls an async factory on a fixed interval, skipping ticks while the previous call hasn't finished. Ideal for tracking a job's status:

```tsx
import { encodeIdSegment, usePoll } from "tempest-react-sdk";
import { api } from "./api";

interface Job {
  id: string;
  status: "pending" | "done" | "failed";
}

export function JobStatus({ jobId }: { jobId: string }) {
  const { data, loading, error, stop } = usePoll<Job>(() => api.get<Job>(`/jobs/${encodeIdSegment(jobId)}`), {
    interval: 3000,
    stopWhen: (job) => job.status !== "pending",
    onError: (err) => console.error(err),
  });

  if (loading && !data) return <p>Checking…</p>;
  if (error) return <p>Failed to query the job.</p>;
  return (
    <div>
      Status: {data?.status}
      <button onClick={stop}>Stop</button>
    </div>
  );
}
```

`usePoll` also returns `start()` to resume manually, and accepts `disabled` to pause without unmounting.

## `generateIdempotencyKey`

Generates a v4 UUID for the `Idempotency-Key` header. Send the **same** value across retries of an operation that must not run twice (a charge, an order creation):

```ts
import { generateIdempotencyKey } from "tempest-react-sdk";
import { api } from "./api";

const key = generateIdempotencyKey();

await api.post("/orders", {
  body: { items },
  headers: { "Idempotency-Key": key },
});
```

!!! warning "Generate the key once per operation, not per attempt"
    If you generate a new key on each retry, the server treats every call as new and the protection is gone. Create the key **before** the retry loop and reuse it.

## Errors

`ApiError = { status, detail, body }`. Always throw — never return a falsy result. UIs can react by `status`:

```ts
import type { ApiError } from "tempest-react-sdk";
import { api } from "./api";

try {
  await api.get("/users/me");
} catch (err) {
  const error = err as ApiError;
  if (error.status === 403) toast.error("No permission");
  else toast.error(error.detail);
}
```

!!! info "`error.fields` — the guilty field, whether it arrives in a list or in a key"
    A **plain FastAPI** validation error arrives as `detail: [{ loc, msg, type }]`, and the client builds two things out of that list:

    - **`error.fields`** — `{ email: "Field required", "items.0.price": "Input should be greater than 0" }`, keyed by field path, which is what a form needs. The `loc` prefix that only names the request part (`body`, `query`, `path`, `header`, `cookie`) is dropped. A field that fails twice keeps the first message — an input shows one error at a time.
    - **`error.detail`** — the same thing flattened into one line, for a log. It carries field paths and the validator's own wording; it is developer text.

    A backend built on [`tempest-fastapi-sdk`](https://mauriciobenjamin700.github.io/tempest-fastapi-sdk/) only sends that list while it has not taken over the handler. Once it has, it names the field in a **key** beside the message — and `fields` reads those too, in this order:

    | Where the field comes from | Example body | Who sends it |
    | --- | --- | --- |
    | `detail[].loc` | `{ "detail": [{ "loc": ["body", "email"], "msg": "Field required" }] }` | plain FastAPI (`RequestValidationError` with no handler of its own) |
    | `detail.field` | `{ "detail": { "detail": "Cidade não encontrada…", "field": "city" } }` | `AppException` / `ValidationException` raised with a dict message |
    | `field` | `{ "detail": "Value error, … for field 'phone' in 'body'", "field": "phone" }` | a `RequestValidationError` handler that flattens the list |
    | `details.field` | `{ "detail": "Coluna inválida", "details": { "field": "criado_em" } }` | the `AppException` context bag |

    When the field arrives in a key, the value on `fields` is **the same sentence** as `error.detail` — the backend sent one message, and it now knows which input it belongs to. The list wins over every key; `details` answers last, because it is a generic context bag whose `field` may be about something that is not on screen at all (a sort column, say).

    ```ts
    import { isApiError } from "tempest-react-sdk";

    try {
      await api.post("/users", { body: form });
    } catch (err) {
      if (isApiError(err) && err.fields) {
        for (const [field, message] of Object.entries(err.fields)) {
          setError(field, { message });
        }
      }
      toast.error(describeApiError(err, "Could not save"));
    }
    ```

    Without `fields` this meant walking `error.body` behind a cast — parsing back apart the line the SDK had just assembled.

!!! warning "Do not put a 422's `detail` on screen"
    `"items.0.price: Input should be greater than 0"` in a pt-BR interface is half an English sentence naming internal structure. That is why `describeApiError` does **not** pass `detail` through when `fields` is set: it returns the validation sentence ("Confira os campos destacados e tente de novo.", translatable via `tempest.error.validation`), and the per-field messages stay where they are useful — on the inputs.

    **With one exception: the rejection that names a single field whose message is `detail` itself.** There `detail` goes to the screen. That is not a guess about the text — it is identity: the SDK fills a single entry from `detail` only for the flattened envelope a `tempest-fastapi-sdk` backend sends, where the server wrote **one finished sentence about one field** ("CPF ou CNPJ inválido"). The string shown is exactly the one already on `error.fields`, so nothing is invented and nothing is lost.

    The line FastAPI assembles never reaches that branch: it comes from the `detail` **list**, and the `fields` entries there are the per-issue messages, not `detail`.

    To force the fixed sentence in that case too, `useDetail: false`. Passing `validation` does **not** switch the exception off, on purpose — `useDescribeApiError` always passes `validation` (translated or defaulted), so treating it as an override would mean the branch never ran in any component.

### From a typed error to the sentence on screen — `describeApiError`

The `try/catch` above writes the sentence by hand, and every app writes the same funnel — getting the same step wrong: a request that **never reached** the server has `status === 0`, and without special handling it renders as "erro 0".

```ts
import { describeApiError } from "tempest-react-sdk";

try {
  await api.get("/orders");
} catch (error) {
  toast.error(describeApiError(error, "Could not load the orders"));
}
```

The funnel, in order:

0. **An abort** — `AbortError`, `SessionSupersededError`, `ResumableUploadSupersededError` → `""`, meaning **show nothing**. See [An abort is not an error](#an-abort-is-not-an-error-isabortlikeerror).
1. **`codes[error.code]`** — the sentence **you** wrote for that backend case. It beats every other step: nothing the funnel derives can match a sentence written by someone who knew both the contract and the screen.
2. **A request that never left** — `status === 0`, or any error while the browser reports itself offline → the offline sentence.
3. **An error that names fields** — `error.fields` is set → the validation sentence, **not** `detail`. That is the FastAPI 422, whose `detail` is technical. The exception is a rejection naming a **single** field whose message is `detail` itself: there `detail` is returned, because it is the same string `fields` carries. The per-field messages stay on `fields` either way.
4. **The backend's `detail`** — the most specific text available, already written for a person.
5. **`fallback`**, with `(HTTP <status>)` appended when a status is known — the screenshot in the support ticket then carries the one fact a developer needs.

### An abort is not an error — `isAbortLikeError`

Three SDK errors are not a failure of anything the person did: `AbortError` (the app called the request off — an `AbortController`, a cancelled query), `SessionSupersededError` (the session that started the operation ended before it settled — `auth.api`, [`withSession`](./auth.md#binding-a-promise-to-its-session-withsession), `uploadWithProgress`) and `ResumableUploadSupersededError` (the account changed under a [resumable upload](./resumable-upload.md)). In all three the person either asked for the stop or is no longer the person the operation was for. There is nothing to show.

Until #895 the funnel did not know that: all three fell through to `fallback` — and, with the browser offline, to the offline sentence. Measured with `npx vitest run src/http/abort-like-error.test.tsx` on the previous `main`: `describeApiError(error, "Failed")` returned `"Failed"` for all three (and for `AbortSignal.abort().reason`), and every app had to remember the filter. The funnel now returns `""` for them, ahead of every other step:

```ts
import { SessionSupersededError, describeApiError, isAbortLikeError } from "tempest-react-sdk";

describeApiError(new SessionSupersededError(), "Failed"); // ""
describeApiError(new DOMException("Aborted", "AbortError"), "Failed"); // ""
describeApiError(new DOMException("t", "TimeoutError"), "Failed"); // "Failed"
isAbortLikeError(new SessionSupersededError()); // true
```

The return type stays `string`, so no caller stops compiling — and `""` already means "show nothing" in the usual sinks:

| Sink | With an abort |
| --- | --- |
| `toast.error(describe(error, …))` from `useToast()` | a toast with no title, text or icon is not shown |
| `{message && <Alert description={message} />}` | `""` is falsy, nothing renders |
| `<ErrorState error={query.error} description={describe(query.error, …)} />` | with `error`, `ErrorState` renders nothing |
| `AuthForm` | no `Alert`; `onError` still receives the error |
| `DataTable` with `onCellChange` | the cell reverts to the previous value, with no message |
| `useErrorHandler()` | the abort does not reach the `ErrorBoundary` |

When the decision has to come **before** the funnel — skipping a `setState`, not reporting to Sentry —, use `isAbortLikeError(error)`:

```ts
import { createApiClient, describeApiError, isAbortLikeError } from "tempest-react-sdk";

const api = createApiClient({ baseURL: "https://api.example.com" });

export async function save(order: { id: string }, notify: (sentence: string) => void): Promise<void> {
  try {
    await api.post("/orders", { body: order });
  } catch (error) {
    if (isAbortLikeError(error)) return;
    notify(describeApiError(error, "Could not save the order"));
  }
}
```

!!! note "`TimeoutError` is not an abort"
    A request abandoned by `AbortSignal.timeout()` **failed**, and the person needs to know. The client's own `timeout` already rejects with a `TempestApiError` of `status: 0`, which reads as the offline sentence. Recognition is by the error's `name`, not `instanceof`: a second copy of the SDK in the bundle (ESM next to CJS) and a `DOMException` from another realm are recognised too.

### `codes` — the switch every app rewrote

The client already surfaces the backend's `code` on `ApiError`, but with nowhere to put it every app writes the same switch to turn it into a sentence in its own language:

```ts
import { describeApiError } from "tempest-react-sdk";

try {
  await api.post("/services/1/candidates", { body: payload });
} catch (error) {
  toast.error(
    describeApiError(error, "Could not apply", {
      codes: {
        SERVICE_FULL: "This service is full.",
        CANDIDATE_ALREADY_EXISTS: "You have already applied.",
      },
    }),
  );
}
```

A code the catalog does not know simply continues down the funnel. With no `codes`, nothing changes.

### `statuses` — the sentence for a failure with no useful body

`codes` translates what the backend named. **`statuses` covers what it did not** — the reference case being the `403` of an admin-only route: the body carries a generic `detail` (or none), so the funnel fell through to the fallback and an administrator read "Não foi possível carregar", when the fact that answers their question is that the listing is restricted.

```ts
describeApiError(error, "Não foi possível carregar os relatos.", {
  codes: { PLAN_REQUIRED: "Esta tela exige plano PRO ativo." },
  statuses: { 403: "Listagem restrita a administradores." },
});
```

The precedence is declared:

1. `codes[error.code]` — the most specific sentence, written by someone who knows the contract.
2. `statuses[error.status]` — the sentence for a class of failure.
3. offline, validation, the server's `detail`, `fallback` — as before.

`statuses` **beats `detail`** on purpose: a generic line emitted by the framework is worse than the sentence the app wrote for that status. Without `statuses`, nothing changes.

!!! warning "Mapping `0` is allowed — and takes the timeout with it"
    A `statuses: { 0: … }` beats the offline sentence, because it is the caller's explicit map and the `offline` option already exists to reword that one. Remember `status: 0` covers **two** things: a request that never reached the server, and one the client itself abandoned on timeout. Mapping `0` means writing one sentence for both.

!!! tip "`useDetail: false` when `detail` is written for developers"
    Some backends write `detail` for the log rather than the screen, or it echoes internals. With `useDetail: false` step 4 is skipped, and the result is always a sentence of yours, the offline one, the validation one, or `fallback` with `(HTTP <status>)`. Offline and validation still apply: they belong to the SDK, not to the backend.

    It is also how you refuse the single-field sentence described above: with `useDetail: false`, a single-field rejection goes back to the validation sentence.

!!! check "The `for field '…' in '…'` tail is trimmed"
    A `tempest-fastapi-sdk` backend flattens a field error into `"CPF ou CNPJ inválido for field 'cpf_cnpj' in 'body'"` — a finished sentence in your language with an English clause glued to the end. The clause carries nothing new: the same two values arrive as `field` and `location`, which is where `error.fields` reads them from. The SDK trims the tail while building the `ApiError`, so `detail` and `fields` come out clean.

    The trim only fires when the tail names **the field the envelope resolved to**. A tail naming some other field is a different shape, or a sentence that genuinely reads that way — either way, text the SDK cannot account for and therefore does not delete.

Two surfaces, one funnel:

| | When to use |
| --- | --- |
| `describeApiError(error, fallback, options?)` | Pure function. Runs in an interceptor, a logger, anywhere outside the React tree. |
| `useDescribeApiError()` | Hook. Resolves the fixed sentence through the active `I18nProvider`; returns `(error, fallback, options?) => string`, taking the same options as the pure function. |

```tsx
import { useDescribeApiError } from "tempest-react-sdk";

const describe = useDescribeApiError();
const { mutate } = useMutation({
  mutationFn: save,
  onError: (error) => toast.error(describe(error, "Could not save")),
});
```

!!! info "The hook does not duplicate the funnel — it only supplies the strings"
    `useDescribeApiError` calls the pure function. Both exist because of **where** the code runs: React context is unreachable from an interceptor, and passing translations by hand through every component is what the hook avoids.

!!! check "Works with no `I18nProvider`, and with no key in the catalog"
    i18n is opt-in in this SDK. With no provider — or a catalog that never defined `tempest.error.offline` — the sentence falls back to the built-in table — English for `en`/`en-*`, pt-BR for any other locale and with no provider — instead of crashing or printing the raw key at the user (which is what `t` returns on a miss). The `detail` of the errors the SDK throws itself (pre-signed limit, expired upload, refused redirect) is re-read in the active language too — see [Hook error messages](./i18n.md#hook-error-messages).

!!! note "The constants that come with it"
    `DEFAULT_API_ERROR_STRINGS` holds the pt-BR sentences used when nothing else
    answers (`offline` and `validation`) — handy as the base for your own.
    `API_ERROR_OFFLINE_KEY` (`"tempest.error.offline"`) and
    `API_ERROR_VALIDATION_KEY` (`"tempest.error.validation"`) are the keys the hook
    looks up; define them in your `messages` to translate each sentence.

!!! warning "A synthetic `detail` does not beat your `fallback`"
    When the response carries no body, `buildApiError` synthesises `Erro <status>`. `describeApiError` recognises that text and prefers your `fallback` — "Erro 500" says strictly less than "Could not load the orders".

## Recap

- `createApiClient({ baseURL, getToken, onUnauthorized, refresh, ... })` creates a typed client; instantiate it once and export it.
- `baseURL` may carry a path (`https://host/api`) or be relative (`"/api"`), and `prefix: "/api"` says the same thing while leaving the env var a bare origin. The leading slash at the call site makes no difference, and the prefix is never applied twice. `buildApiUrl` builds the same URL outside the client.
- 401 with `refresh` → tries to renew and retries once. `onUnauthorized` fires on every unauthorized outcome — no refresh, a refresh that rejected, or a replay that came back 401.
- `retry: true` turns on replays inside the client: idempotent methods only, network/`408`/`425`/`429`/`5xx` only. Writes never replay on their own.
- `logger` is opt-in and the client writes to no console without it: one line per attempt (`debug` under 400, `warn` from 400 up) carrying `requestId`, `status` and `ms`, never a body/header/query string.
- `parseResponse(schema, raw, context)` validates the payload with zod and points at the divergent field in a development build; in any other build, just the generic sentence. In a **Vite** app, call `setDevBuild(import.meta.env.DEV)` once at bootstrap — without it the SDK has no way to know, and the report stays silent.
- `uploadPresignedPost(post, file)` sends straight to storage through the pre-signed `POST`: checks `max_bytes` first, carries no credential at all and returns one `code` (`FILE_TOO_LARGE`, `FILE_TOO_SMALL`, `SIGNED_URL_INVALID`, `SIGNED_URL_EXPIRED`) whether S3 or local storage answered.
- An absolute URL without `params` leaves `buildApiUrl` exactly as it came in — a signed link is not rewritten.
- `uploadWithProgress` uses XHR to report byte-level progress; for a large file, `createResumableUpload` chunks and resumes — see [Resumable upload](./resumable-upload.md).
- `retry` (exponential backoff + `shouldRetry`) and `usePoll` (interval with overlap guard) cover flaky operations and job tracking.
- `generateIdempotencyKey` — generate once per operation, reuse across retries.
- A dynamic id in the path always goes through `encodeIdSegment(id)`: a `../` or `?` in the id does not walk the authenticated request to another endpoint.
- `csrf: true` echoes the `csrf_token` cookie in `X-CSRF-Token` on every write, never on a read, never to another origin, including on `skipAuth` — the pair a cookie session (`withCredentials`) requires. The defaults are those of `tempest-fastapi-sdk`'s `CSRFMiddleware`.
- `describeApiError(error, fallback)` (pure) and `useDescribeApiError()` (i18n-aware) turn the typed error into the sentence on screen, treating `status === 0` as offline instead of "erro 0" and an error carrying **several** fields as the validation sentence instead of `detail`. A **single**-field rejection whose message is `detail` itself shows `detail` — the sentence the server wrote for that field. `useDetail: false` refuses it.
- An abort is not an error: `AbortError`, `SessionSupersededError` and `ResumableUploadSupersededError` come out of the funnel as `""`, and `isAbortLikeError(error)` decides ahead of it. `useToast()`, `ErrorState` with `error`, `AuthForm`, `DataTable` and `useErrorHandler` show nothing for them.
- `error.fields` indexes the per-field messages — from a FastAPI 422's list, or from the `detail.field` / `field` / `details.field` keys a `tempest-fastapi-sdk` backend sends. It is the shape that goes straight into a form's `setError`.

## See also

- [Auth + Guard](./auth.md)
- [Passkeys](./passkeys.md) — passwordless sign-in on top of the same client
- [Resumable upload (tus)](./resumable-upload.md) — when one request is not enough
- [Logger](./logger.md) — the `logger` the client accepts
- [Query](./query.md) — powers your `queryFn`s
- [SSE](./sse.md) — uses `withCredentials` just like the client
- Diagram: [request-flow.drawio](./diagrams/request-flow.drawio)
