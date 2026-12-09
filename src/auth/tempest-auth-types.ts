import type { ApiClient, CsrfOptions, RetryOptions } from "../http";
import type { createAuthStore } from "./create-auth-store";

/** The token envelope returned by a Tempest FastAPI SDK login/refresh route. */
export interface TempestTokenResponse {
    /** The bearer access token. */
    access_token: string;
    /** Token type — always `"bearer"` for the SDK. */
    token_type?: string;
    /** Optional refresh token (when the API returns it in the body, not a cookie). */
    refresh_token?: string;
}

/**
 * What {@link CreateTempestAuthOptions.onSessionEnd} receives about the session
 * that just ended.
 */
export interface TempestSessionEnd<TUser> {
    /**
     * Why it ended: `"logout"` for an explicit `logout()`, `"expired"` when the
     * client ended it on its own — the refresh failed, the request replayed
     * after a refresh still came back `401`, or a sign-in's user failed to
     * load from `mePath` and the sign-in was undone (#748) — and `"switch"`
     * when `login()` succeeded for another set of credentials while this
     * session was live.
     */
    reason: "logout" | "expired" | "switch";
    /** The user of the ended session, as the store held it. */
    user: TUser | null;
    /** The access token of the ended session, or `null` when it had none. */
    token: string | null;
    /**
     * A client that sends the ended session's access token — the store has
     * already been cleared, so `auth.api` no longer does.
     *
     * Use it for the server-side half of the teardown, such as deleting this
     * browser's push subscription. It never refreshes and never ends a session:
     * a `401` here just rejects. On `"logout"` the token is usually still
     * valid; on `"expired"` the server has already refused it, so expect the
     * call to fail and keep the local half of the teardown independent of it.
     */
    api: ApiClient;
    /**
     * Whether another tab of the origin ended or replaced the session, and this
     * tab is only catching up (#524). With `storage: "local"` the session's
     * keys are shared by every tab, so a `logout()` or a `login()` in one tab
     * ends the session in all of them: `reason` is `"logout"` when the other
     * tab left no session behind and `"switch"` when it installed another
     * account.
     *
     * The other tab already ran this hook for the same session. Teardown that
     * lives in this tab's memory (an in-memory cache, an open socket) still has
     * to run here; teardown of state the origin shares (IndexedDB, Cache
     * Storage, a push subscription) was done there, and on `"switch"` redoing
     * it here would wipe what the new account already wrote — skip it when
     * this is `true`.
     */
    elsewhere: boolean;
}

export interface CreateTempestAuthOptions<TUser> {
    /** Base URL of the API. Required. */
    baseURL: string;
    /**
     * Path segment the API is mounted under, such as `"/api"`, forwarded to
     * every client this preset builds — see the `prefix` option of
     * `createApiClient`.
     *
     * Safe to combine with the default paths below: the prefix is applied at
     * most once, so `"/api/auth/login"` under a `"/api"` prefix stays
     * `"/api/auth/login"`.
     */
    prefix?: string;
    /** Login route (`POST`). Default: `"/api/auth/login"`. */
    loginPath?: string;
    /** Refresh route (`POST`). Default: `"/api/auth/refresh"`. */
    refreshPath?: string;
    /**
     * Server-side logout route (`POST`), called by an explicit `logout()` to
     * revoke the ending session. Off by default.
     *
     * `logout()` alone only clears client state, and an HttpOnly refresh
     * cookie is out of its reach: with `withCredentials`, the cookie stays
     * redeemable until the backend revokes it. The tempest-fastapi-sdk mounts
     * `POST /auth/logout` (`204`, idempotent) when it stores refresh tokens in
     * the database — at `/auth/cookie/logout` when it delivers tokens both in
     * the body and in cookies — and stateless refresh tokens cannot be
     * revoked, so the route is absent there.
     *
     * The request goes out through the ended session's client (the same one
     * `onSessionEnd` receives, carrying its access token), with the body that
     * `refreshBody` builds from the refresh token stored before the clear:
     * `{ refresh_token }` in body mode, no body in cookie mode, which is what
     * that route reads. The local clear does not wait on it — `isAuthenticated`
     * is still `false` when `logout()` returns — but the promise `logout()`
     * returns does, so a navigation after `await auth.logout()` does not abort
     * it. A failure (network, `4xx`, `5xx`) is swallowed: revocation is
     * best-effort and never keeps the user signed in. A `login()` started
     * while it is in flight waits for it, because the logout response clears
     * the auth cookies and would otherwise clear the new account's.
     *
     * An explicit `logout()` revokes, and so does a `"switch"` in body mode:
     * the replaced session's refresh token is still in the client's hands, and
     * the tempest-fastapi-sdk revokes by rotation family, so the session the
     * new login opened is untouched even for the same user. Before 0.82.0 a
     * switch revoked nothing and the replaced token stayed redeemable until it
     * expired. A `"switch"` in cookie mode does not revoke — the cookie jar
     * already holds the new account's cookie — and on `"expired"` the server
     * has already refused the session.
     *
     * Overlapping sign-outs each send their own revocation, and `login()` waits
     * for all of them — at most 10 seconds, so one that
     * never answers delays the sign-in instead of blocking it. In cookie mode,
     * a revocation also waits (within the same bound) for the login and
     * refresh responses that were in flight when `logout()` ran: the server
     * sets the ended session's cookie when that response arrives, and a
     * revocation sent earlier would leave it behind. With `storage: "local"`
     * that covers a refresh another tab has in flight too: the revocation is
     * sent under the origin-wide refresh Web Lock every redemption holds, so
     * it carries the rotated cookie (#913). Without the Web Locks API, with
     * `storage: "session"` or past the bound, it waits only for this tab's
     * own requests. In body mode, the refresh
     * token such a superseded response brings back is revoked on its own.
     */
    logoutPath?: string;
    /**
     * Called with the error when a `logoutPath` revocation fails — network
     * failure, `4xx` or `5xx`. `logout()` still resolves, since the local
     * sign-out already happened; this is where the app logs or retries. A dev
     * build also warns in the console. Errors it throws are swallowed.
     */
    onLogoutError?: (error: unknown) => void;
    /** Optional current-user route (`GET`) called after login/refresh. */
    mePath?: string;
    /** Persist key for the store. Default: `"tempest-auth"`. */
    storeName?: string;
    /** Storage backend. Default: `"local"`. */
    storage?: "local" | "session";
    /** Send cookies (needed when the refresh token lives in an httpOnly cookie). */
    withCredentials?: boolean;
    /**
     * CSRF token for every write, forwarded to `createApiClient`'s `csrf`. Off
     * by default; `true` echoes the `csrf_token` cookie as `X-CSRF-Token`.
     *
     * The pair to `withCredentials`: once the refresh token lives in a cookie,
     * the browser attaches it to a `POST /auth/refresh` that another site
     * triggers. Login and refresh carry the header too — they go out with
     * `skipAuth`, and the CSRF header does not follow auth.
     */
    csrf?: boolean | CsrfOptions;
    /** Custom fetch implementation (testing / SSR). Defaults to `globalThis.fetch`. */
    fetcher?: typeof fetch;
    /**
     * Extract tokens from a login/refresh response. Default reads
     * `access_token` + `refresh_token`.
     */
    parseTokens?: (data: unknown) => { token: string; refreshToken?: string };
    /** Pull the user out of the login response, when the API embeds it. */
    parseUser?: (data: unknown) => TUser | null;
    /**
     * Build the refresh request body. Default sends `{ refresh_token }` when a
     * refresh token is stored, else `undefined` (cookie-based refresh).
     */
    refreshBody?: (refreshToken: string | null) => unknown;
    /**
     * Retry policy for `api`, forwarded to {@link createApiClient}. Off by
     * default; `true` enables the conservative built-in policy, which never
     * replays a write.
     */
    retry?: boolean | RetryOptions;
    /**
     * Where to send the browser when the session ends — a hard navigation via
     * `window.location.assign`, after the store is cleared.
     *
     * **Prefer leaving this unset.** `logout()` already clears the store, so a
     * `<RouteGuard when={isAuthenticated} redirectTo="/login">` wrapped around
     * the protected area navigates on its own, which keeps the SPA alive and the
     * router history intact. Reach for this only when the expiry can happen
     * outside any guarded subtree and a full reload is acceptable.
     */
    redirectTo?: string;
    /**
     * Tear down per-user state when a session ends — on an explicit `logout()`,
     * when the client ends the session on its own after a failed refresh, and
     * when a successful `login()` replaces a live session. Without it, the automatic path had no place to hook into, and
     * state derived from the user (a push subscription, a persisted query
     * cache, a background-sync queue) survived into the next account.
     *
     * Order, on every path:
     *
     * 1. any refresh still in flight is superseded, so it cannot reinstall the
     *    ending session's tokens;
     * 2. the store and the stored refresh token are cleared — synchronously, so
     *    `isAuthenticated` is already `false` when `logout()` returns;
     * 3. this hook runs with a {@link TempestSessionEnd} whose `api` still sends
     *    the ended session's access token;
     * 4. on `"expired"` with `redirectTo` set, the browser navigates — after the
     *    hook settled, even if it threw; on `"switch"`, the new session is
     *    installed — after the hook settled, even if it threw.
     *
     * It may be async. `logout()` resolves when it settles and rejects with what
     * it threw; on the automatic path the error is swallowed, because the
     * request that ended the session already rejects with its own `401`. It
     * runs once per session: a second `logout()`, or the other requests of a
     * burst of `401`s, find nothing left to end and skip it.
     *
     * On `"switch"` the hook runs only **after** the new credentials were
     * accepted, so a failed `login()` leaves the live session untouched. It runs
     * **before** the new session is installed: teardown of the previous
     * account's state (clearing a persisted cache, a background-sync queue) has
     * to finish before the new account's requests start filling them, or it
     * would wipe — or race with — the new account's data. The cost is that
     * `isAuthenticated` is `false` while the hook runs, which a route guard may
     * act on; keep the hook short. Its error is swallowed there, since the
     * login itself succeeded.
     *
     * Inside the hook, reach the backend only through `session.api`. `auth.api`
     * goes out with no token; `auth.login()` waits on the teardown in progress —
     * this hook — and never settles. Telling the hook apart from an outside
     * caller would need an async context the browser does not have, so this is
     * a documented rule, not a runtime check.
     */
    onSessionEnd?: (session: TempestSessionEnd<TUser>) => void | Promise<void>;
}

export interface TempestAuth<TUser, TCredentials> {
    /** The persisted Zustand auth store hook (compatible with `<AuthGuard>`). */
    useAuthStore: ReturnType<typeof createAuthStore<TUser>>;
    /** A `createApiClient` wired with bearer auth + 401 → refresh → retry. */
    api: ApiClient;
    /** Authenticate, store the session, and resolve the user (or null). */
    login: (credentials: TCredentials) => Promise<TUser | null>;
    /**
     * End the session: supersede any refresh in flight, clear the store and the
     * stored refresh token, then run `onSessionEnd`.
     *
     * The store is cleared synchronously, before the first `await`, so callers
     * that ignore the promise see the signed-out state at once. The promise
     * resolves when `onSessionEnd` settled — and, with `logoutPath`, when the
     * server-side revocation settled too — and rejects with the hook's error;
     * a failed revocation never rejects it.
     */
    logout: () => Promise<void>;
    /**
     * Refresh the access token (deduplicated across concurrent callers).
     *
     * When both the access token held and the one redeemed are JWTs with a
     * `sub` claim and the subjects differ, the redeemed credential — a refresh
     * cookie another sign-in replaced — belongs to another account. That is
     * an account switch, not a rotation: the held session ends with
     * `onSessionEnd` `"switch"`, the new one gets a lineage of its own and its
     * user is loaded, exactly as `login()` would; `refresh()` resolves with it
     * installed, and a `401` replay of the previous account's request rejects
     * with {@link SessionSupersededError} instead of going out as the new one
     * (#579). With opaque tokens there is no subject to compare, and the
     * redemption counts as a rotation — call `restore()` where a sign-in may
     * have happened outside `login()`.
     *
     * @throws {SessionSupersededError} When the session ended or changed while
     *   the refresh was in flight; its tokens were discarded. That includes a
     *   `logout()` or `login()` landing after the redemption of another
     *   account and before the switch: it wins over the switch (#591). And a
     *   `login()` still in flight when the redemption brought another account:
     *   the explicit sign-in wins, the switch is discarded and, in body mode,
     *   its refresh token revoked (#595).
     */
    refresh: () => Promise<void>;
    /**
     * Redeem the refresh credential as a **new sign-in**: whatever it signs in
     * replaces the session installed now, like `login()` with no credentials.
     *
     * For the point where the app knows a sign-in happened outside `login()`
     * — the OAuth or magic-link callback that set the refresh cookie. The
     * session held, if any, ends with `onSessionEnd` `"switch"` only once the
     * redemption succeeded, the new one gets a lineage of its own, and the
     * user is loaded (`parseUser`, then `mePath`). A failed redemption leaves
     * the held session untouched.
     *
     * `refresh()` cannot make that call on its own when tokens are opaque: a
     * rotation of the same account and another account's cookie look alike,
     * and comparing `mePath` users would cost a request per rotation and
     * reopen #544. So the boot keeps `refresh()` — a reload must not end the
     * session — and the callback uses this. Called where no sign-in happened,
     * it costs a needless switch: an upload bound to the session starts over.
     *
     * Two tabs restoring together redeem once (#594). The redemption holds an
     * origin-wide sign-in lock until the session it brought is installed, so a
     * tab that calls `restore()` meanwhile waits for it and adopts that
     * session — its own, if any, ends with `onSessionEnd` `"switch"` and
     * `elsewhere: true` — and a `refresh()` that waited behind it follows the
     * new session instead of redeeming the refresh token it spent. Until
     * 0.84.0 the waiting tab redeemed again: a spent token, which a backend
     * with reuse detection answers by revoking the whole family, or none at
     * all, since the restoring tab's teardown had already cleared it.
     *
     * @returns The user of the new session, or null.
     * @throws {SessionSupersededError} When a `logout()` or `login()` moved
     *   the session while it was in flight; the new tokens are discarded. Also
     *   when the other tab's sign-in it waited for left no session to adopt.
     */
    restore: () => Promise<TUser | null>;
    /** The current access token, or null. */
    getToken: () => string | null;
    /**
     * The key of the session signed in now, or `null` when nobody is.
     *
     * It changes when the session is replaced — `login()`, even into the same
     * account, a sign-in or sign-out in another tab, `logout()` — and stays
     * the same while that session's tokens rotate: it is the session lineage
     * `login()` mints, not the token. That is the identity a per-session
     * resource needs. `useTicketEventStream`/`createTicketEventStream` read it
     * on their own from `api`, and `createResumableUpload` from `getToken`;
     * pass it as `sessionKey` or `getPrincipal` anywhere else.
     *
     * A session restored by `refresh()` with none installed — the boot
     * restore from a refresh cookie, an OAuth callback — is a new sign-in and
     * gets a lineage of its own, like `login()` (#561). A session persisted
     * before lineages existed has none in storage; its key is minted by this
     * preset for as long as that session lasts, so it survives the session's
     * rotations but no other session ever shares it. Until 0.82.0 both cases
     * answered one constant for every account, and an upload bound by
     * `getToken: auth.getToken` was resumed by the next account restored the
     * same way.
     *
     * A `refresh()` that redeems another account while a session is installed
     * changes the key too, when JWT subjects tell the accounts apart; with
     * opaque tokens `restore()` is the call that does (#579). Until 0.83.0 such
     * a redemption kept the previous account's key.
     */
    sessionKey: () => string | null;
    /**
     * Whether the session this preset holds is settled — `false` while it is
     * still being decided (#596).
     *
     * It is `false` while a `login()`, a `restore()` or an account switch is
     * in flight (their user load included), and while a `refresh()` runs with
     * no token installed — the boot restore from a refresh cookie. It is
     * `true` otherwise, signed in or signed out: a signed-out answer is then
     * the real one, not "the restore has not answered yet".
     *
     * What it is for: a store that persists per-account data across boots
     * must not stamp it while the account is unknown. A cookie app reads
     * nobody signed in until its restore answers, and the persisted query
     * cache used to stamp the signed-in account's responses as anonymous in
     * that window, for the next signed-out boot to hydrate.
     * `persistQueryClientOffline({ auth })` reads it on its own.
     *
     * It says nothing about the user profile: a session restored by
     * `refresh()` installs a token and a `sessionKey()` without loading the
     * user. A principal read from the user is known only once that user is
     * there, which `persistQueryClientOffline` also checks.
     */
    isSessionKnown: () => boolean;
    /**
     * Stop following the other tabs: removes the `storage` listener this
     * preset adds to `window`. Idempotent.
     *
     * An app keeps one preset for the page's lifetime and never needs it; it
     * exists for tests and hot-module reload, which build several presets in
     * one window. A disposed preset still compares the shared storage with
     * its session before every refresh, so it never redeems another tab's
     * refresh token.
     */
    dispose: () => void;
}
