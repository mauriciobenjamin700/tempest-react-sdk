import { createApiClient } from "../http";
import { bindSessionIdentity, type SessionIdentity } from "./session-identity";
import { createAuthStore } from "./create-auth-store";
import type { AuthState } from "./create-auth-store";
import { createAuthLocks } from "./tempest-auth-locks";
import { createRevocation } from "./tempest-auth-revocation";
import { createRotation, type Rotation } from "./tempest-auth-rotation";
import { createSessionLifecycle, type SessionLifecycle } from "./tempest-auth-session";
import { createSignIn, type RedemptionDeps } from "./tempest-auth-sign-in";
import { createSessionSlots } from "./tempest-auth-storage";
import {
    checkedTokens,
    defaultParseTokens,
    newLineage,
    warnCookieWithoutLogout,
} from "./tempest-auth-support";
import type { CreateTempestAuthOptions, TempestAuth } from "./tempest-auth-types";

export type {
    CreateTempestAuthOptions,
    TempestAuth,
    TempestSessionEnd,
    TempestTokenResponse,
} from "./tempest-auth-types";

/**
 * Turn-key auth preset wiring `createAuthStore` + `createRefreshQueue` +
 * `createApiClient` to the Tempest FastAPI SDK auth contract: login returns
 * `{ access_token, token_type }`, requests carry `Authorization: Bearer`, and a
 * `401` triggers a single deduplicated refresh + replay.
 *
 * The session is cleared whenever that path ends unauthorized anyway — the
 * refresh threw, or the replay came back `401` — so a refresh token that the
 * backend has revoked cannot leave the app holding a dead session. With
 * `redirectTo` set, the browser also leaves the page; without it, clearing the
 * store is enough for a `<RouteGuard>` to navigate on its own.
 *
 * Every refresh is bound to a **session epoch**, bumped by `logout()` and by a
 * `login()` whose credentials were accepted. A refresh that resolves after its epoch ended discards
 * what it brought back and rejects with {@link SessionSupersededError}, which
 * the client passes through without ending the new session. Before 0.77.0 a
 * refresh that was in flight during `logout()` reinstalled the old tokens —
 * and after `logout()` + `login(B)`, replaced B's token with A's while the UI
 * showed B (#435). A `401` from a request sent under an ended session is
 * refused the same way, instead of being replayed as the account signed in now.
 *
 * A `401` from a request that carried no token, while no session is installed,
 * surfaces without a refresh: in cookie mode that refresh would be answered by
 * the HttpOnly cookie `logout()` cannot clear, signing the previous account
 * back in (#474). With a `login()` in flight, that `401` waits for it and
 * replays with the token it installed, or surfaces when it failed — still
 * without a refresh (#496). Restore a session at boot with an explicit
 * `refresh()`, and pass `logoutPath` so the backend revokes the cookie:
 * without a working revocation, that boot `refresh()` restores the previous
 * account for whoever uses the browser next.
 *
 * With `storage: "local"` the session belongs to the **origin**, not the tab:
 * every tab reads and writes the same keys and follows what another tab wrote
 * — on the `storage` event and, before any refresh, `logout()` or ending of
 * the session, by comparing the stored session with the one it holds. A
 * rotation elsewhere is adopted; a logout or another account's login
 * elsewhere ends the session here too, with `onSessionEnd` told it happened
 * `elsewhere`. Before 0.81.0 a tab left open after logout kept account A and,
 * on its next `401`, redeemed account B's refresh token from the shared
 * storage, persisting `{ user: A, token: B }` (#524). Whether the stored
 * session is the held one is decided by a **session lineage** that `login()`
 * mints and every rotation keeps — not by comparing users, which took two
 * sign-ins whose user had not loaded yet for the same account (#544). Two tabs
 * never redeem the same refresh token at once: the redemption runs under an
 * origin-wide Web Lock when the browser has one, and a redemption installed as
 * a sign-in — `restore()`, an account switch — holds a second one until it is
 * installed, so no tab presents the token it spent meanwhile (#594).
 * `storage: "session"` is per tab and behaves as before.
 *
 * Refreshes are collapsed per rotation, not just per overlap: a `401` whose
 * request left with a token that has since been replaced in the same session
 * replays with the new token and refreshes nothing. Three expired requests take
 * one refresh whether their `401`s arrive together or one after another.
 *
 * @example
 * const auth = createTempestAuth<User, { email: string; password: string }>({
 *     baseURL: import.meta.env.VITE_API_URL,
 *     mePath: "/api/auth/me",
 * });
 *
 * await auth.login({ email, password });   // stores session, returns the user
 * const orders = await auth.api.get("/api/orders");  // sends the bearer token
 * await auth.logout();                      // clears, then runs onSessionEnd
 *
 * @param options - The auth configuration.
 * @returns The store hook, a wired API client, and login/logout/refresh helpers.
 */
export function createTempestAuth<TUser, TCredentials = { email: string; password: string }>(
    options: CreateTempestAuthOptions<TUser>,
): TempestAuth<TUser, TCredentials> {
    const {
        baseURL,
        prefix,
        loginPath = "/api/auth/login",
        refreshPath = "/api/auth/refresh",
        logoutPath,
        onLogoutError,
        mePath,
        storeName = "tempest-auth",
        storage = "local",
        withCredentials = false,
        csrf,
        fetcher,
        parseTokens = defaultParseTokens,
        parseUser,
        refreshBody = (rt) => (rt ? { refresh_token: rt } : undefined),
        retry,
        redirectTo,
        onSessionEnd,
    } = options;

    if (withCredentials && !logoutPath) warnCookieWithoutLogout(storeName);

    const useAuthStore = createAuthStore<TUser>({ name: storeName, storage });
    const slots = createSessionSlots<TUser>(storeName, storage);
    const locks = createAuthLocks(storeName, storage);

    const state = (): AuthState<TUser> => useAuthStore.getState();
    const getToken = (): string | null => state().token;

    const revocation = createRevocation<TUser>({
        baseURL,
        prefix,
        logoutPath,
        onLogoutError,
        withCredentials,
        csrf,
        fetcher,
        refreshBody,
        state,
        readRefreshToken: slots.readRefreshToken,
        underRefreshLock: locks.underRefreshLock,
    });

    const session: SessionLifecycle<TUser> = createSessionLifecycle<TUser>({
        useAuthStore,
        state,
        slots,
        endedSessionApi: revocation.endedSessionApi,
        revoke: revocation.revoke,
        onSessionEnd,
        redirectTo,
        rotate: (): Promise<void> => rotation.rotate(),
    });

    const api = createApiClient({
        baseURL,
        prefix,
        withCredentials,
        csrf,
        fetcher,
        getToken,
        getSessionEpoch: session.epoch,
        refresh: (context) => rotation.refreshFor(context),
        retry,
        onUnauthorized: (response, context) => rotation.onUnauthorized(response, context),
    });

    const redemption: RedemptionDeps<TUser> = {
        api,
        refreshPath,
        parseTokens: (data) => checkedTokens(parseTokens(data)),
        refreshBody,
        state,
        getToken,
        slots,
        session,
        locks,
        revocation,
    };
    const signIn = createSignIn<TUser, TCredentials>({
        ...redemption,
        loginPath,
        mePath,
        parseUser,
    });
    const rotation: Rotation = createRotation<TUser, TCredentials>({ ...redemption, signIn });

    /**
     * Read from the store's token and the held lineage. Both move before the
     * store notifies: `login()` writes the lineage before installing the
     * token, `finish()` clears the token in the notifying `logout()` call and
     * the lineage only after — which the token check already reads as `null` —
     * and following another tab updates the held lineage before `setState`.
     * So every store listener sees the key of the state it is told about.
     *
     * A session persisted before lineages existed has no lineage to read.
     * Writing one for it would make every other tab holding the same session
     * see another lineage — an account switch — so its key is minted here, in
     * memory, once per epoch: the epoch moves whenever the session ends or is
     * replaced and never on a rotation, which is exactly the lifetime a
     * session key needs. A reload mints another, so an upload bound to such a
     * session starts over instead of resuming; the next `login()` gives it a
     * lineage and that cost goes away.
     */
    let unlineaged: { epoch: number; key: string } | null = null;
    const sessionKey = (): string | null => {
        if (getToken() === null) return null;
        const heldLineage = slots.heldLineage();
        if (heldLineage !== null) return heldLineage;
        const epoch = session.epoch();
        if (unlineaged?.epoch !== epoch) unlineaged = { epoch, key: newLineage() };
        return unlineaged.key;
    };
    const identity: SessionIdentity = {
        current: sessionKey,
        subscribe: (listener) => useAuthStore.subscribe(listener),
    };
    bindSessionIdentity(api, identity);
    bindSessionIdentity(getToken, identity);
    bindSessionIdentity(sessionKey, identity);

    const isSessionKnown = (): boolean =>
        signIn.pending() === 0 && !(rotation.rotating() && getToken() === null);

    /**
     * Follow a write another tab made to this session's keys. The browser
     * fires `storage` only in the tabs that did not write; `key` is null when
     * the other tab cleared the whole storage.
     *
     * @param event - The storage event.
     */
    function onStorage(event: StorageEvent): void {
        if (event.storageArea !== slots.area()) return;
        if (
            event.key !== null &&
            event.key !== storeName &&
            event.key !== slots.refreshKey &&
            event.key !== slots.lineageKey
        ) {
            return;
        }
        session.followSharedSession();
    }

    const host = typeof window === "undefined" ? null : window;
    host?.addEventListener("storage", onStorage);
    const dispose = (): void => host?.removeEventListener("storage", onStorage);

    return {
        useAuthStore,
        api,
        login: signIn.login,
        logout: session.logout,
        refresh: session.refresh,
        restore: signIn.restore,
        getToken,
        sessionKey,
        isSessionKnown,
        dispose,
    };
}
