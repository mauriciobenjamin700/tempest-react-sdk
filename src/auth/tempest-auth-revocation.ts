import { createApiClient } from "../http";
import type { ApiClient } from "../http";
import { isDevBuild } from "../utils/dev-mode";
import type { AuthLocks } from "./tempest-auth-locks";
import { LOGOUT_REVOCATION_WAIT_MS, settleWithin } from "./tempest-auth-support";
import type { CreateTempestAuthOptions } from "./tempest-auth-types";

/** What `createRevocation` needs from the preset. */
export interface RevocationDeps<TUser> extends Pick<
    CreateTempestAuthOptions<TUser>,
    "baseURL" | "prefix" | "csrf" | "fetcher" | "logoutPath" | "onLogoutError"
> {
    /** Whether the refresh credential is an HttpOnly cookie. */
    withCredentials: boolean;
    /** Builds the refresh and logout body from a refresh token. */
    refreshBody: (refreshToken: string | null) => unknown;
    /** The session this tab holds now. */
    state: () => { user: TUser | null; token: string | null };
    /** The refresh token as the storage holds it now. */
    readRefreshToken: () => string | null;
    /** The origin refresh lock, see `createAuthLocks`. */
    underRefreshLock: AuthLocks["underRefreshLock"];
}

/** The `logoutPath` revocations of one preset, and what they wait for. */
export interface Revocation {
    /** Every revocation still in flight; `login()` waits for them. */
    revocations: ReadonlySet<Promise<void>>;
    /** Track a login or refresh request, see `createRevocation`. */
    trackCredentialRequest: <T>(request: Promise<T>) => Promise<T>;
    /** Revoke what a superseded response brought, see `createRevocation`. */
    revokeDiscarded: (token: string | null, refreshToken: string | undefined) => void;
    /** A client bound to an ended session's token, see `createRevocation`. */
    endedSessionApi: (token: string | null) => ApiClient;
    /** Revoke the session about to end, see `createRevocation`. */
    revoke: () => Promise<void> | null;
}

/**
 * Bind the `logoutPath` revocations of one `createTempestAuth` preset: the
 * one `logout()` sends for the session it ends, the ones that discard what a
 * superseded login or refresh brought back, and the bookkeeping that lets a
 * cookie-mode revocation wait for the responses that set the cookie it
 * revokes.
 *
 * @param deps - The preset's configuration and its view of the session.
 * @returns The bound revocation helpers.
 */
export function createRevocation<TUser>(deps: RevocationDeps<TUser>): Revocation {
    const {
        baseURL,
        prefix,
        logoutPath,
        onLogoutError,
        withCredentials,
        csrf,
        fetcher,
        refreshBody,
        state,
        readRefreshToken,
        underRefreshLock,
    } = deps;
    const revocations = new Set<Promise<void>>();
    const credentialRequests = new Set<Promise<unknown>>();

    /**
     * Track a login or refresh request until it settles, so a cookie-mode
     * revocation can wait for the response that sets the cookie it revokes.
     *
     * @param request - The request in flight.
     * @returns The same request.
     */
    function trackCredentialRequest<T>(request: Promise<T>): Promise<T> {
        const settled = request.then(
            () => undefined,
            () => undefined,
        );
        credentialRequests.add(settled);
        void settled.then(() => credentialRequests.delete(settled));
        return request;
    }

    /**
     * Surface a failed revocation: `onLogoutError`, plus a console warning in a
     * dev build.
     *
     * @param error - What the revocation rejected with.
     */
    function reportLogoutError(error: unknown): void {
        if (isDevBuild()) {
            console.warn(
                "[tempest-react-sdk] createTempestAuth: logoutPath revocation failed",
                error,
            );
        }
        try {
            onLogoutError?.(error);
        } catch {
            return;
        }
    }

    /**
     * Send one `logoutPath` revocation and track it until it settles. Never
     * rejects.
     *
     * @param build - Produces the request, after whatever wait it needs.
     * @returns A promise settling when the revocation settled.
     */
    function trackRevocation(build: () => Promise<unknown>): Promise<void> {
        const tracked = (async () => {
            try {
                await build();
            } catch (error) {
                reportLogoutError(error);
            }
        })();
        revocations.add(tracked);
        void tracked.then(() => revocations.delete(tracked));
        return tracked;
    }

    /**
     * Revoke, in body mode, the refresh token a superseded login or refresh
     * brought back. Nobody can use it — the client discarded it — but it would
     * stay valid on the server until it expires.
     *
     * Cookie mode is left to `revoke()`, which waits for these responses
     * instead: re-sending a cookie revocation here could carry whichever
     * account's cookie the browser holds by then.
     *
     * @param token - The superseded response's access token.
     * @param refreshToken - The superseded response's refresh token.
     */
    function revokeDiscarded(token: string | null, refreshToken: string | undefined): void {
        if (!logoutPath || withCredentials || !refreshToken) return;
        void trackRevocation(() =>
            endedSessionApi(token).post<unknown>(logoutPath, {
                body: refreshBody(refreshToken),
            }),
        );
    }

    /**
     * A client that sends an ended session's access token, and never refreshes
     * or ends a session: a `401` there just rejects.
     *
     * @param token - The ended session's access token.
     * @returns The client `onSessionEnd` and the `logoutPath` call go through.
     */
    function endedSessionApi(token: string | null): ApiClient {
        return createApiClient({
            baseURL,
            prefix,
            withCredentials,
            csrf,
            fetcher,
            getToken: () => token,
        });
    }

    /**
     * Send the `logoutPath` revocation for the session about to end, with the
     * credentials it holds now — read before `finish` clears them.
     *
     * Skipped without `logoutPath`, and in body mode when there is nothing to
     * revoke; in cookie mode it always goes out, since the cookie it revokes is
     * invisible to the client. Never rejects.
     *
     * In cookie mode it first waits — at most
     * {@link LOGOUT_REVOCATION_WAIT_MS} in all — for the login and refresh
     * responses in flight right now: each one sets a cookie for the session
     * this `logout()` ends, and a revocation that left before it would leave
     * that cookie behind.
     *
     * "In flight" covers every tab of the origin, not only this preset (#913,
     * security audit run-21): the revocation is sent under the origin refresh
     * lock, see `createAuthLocks`, which every redemption holds for its round
     * trip. A refresh another tab already has on the wire therefore answers —
     * and its `Set-Cookie` lands in the shared jar — before the revocation
     * reads the jar, so it revokes the rotated cookie instead of the one that
     * refresh spent. Before, the revocation carried the pre-rotation cookie,
     * the other tab discarded its redemption as superseded (in cookie mode a
     * discarded redemption is not revoked, see `revokeDiscarded`), and against
     * a backend that revokes only the cookie it is presented the rotated one
     * survived: the next page's boot `refresh()` signed the account back in.
     * Holding the lock through the send also keeps a redemption that starts
     * meanwhile — a page booting in another tab — from rotating the cookie
     * while the revocation is on the wire.
     *
     * Only the refresh lock, never the sign-in lock: the sign-in lock is held
     * across `onSessionEnd` and the user load of a sign-in, and a `logout()`
     * from that hook — or `undoSignIn` after the user failed to load — would
     * wait on its own tab. No caller holds the refresh lock while it waits on
     * a revocation: a redemption never awaits a hook or a `logout()`, so the
     * lock is released by a network round trip, never by this call. Bounded
     * and fail-open like every lock here: without the Web Locks API, with
     * `storage: "session"`, or after {@link LOGOUT_REVOCATION_WAIT_MS} behind
     * a tab that never releases the lock, it is sent without it — the
     * behaviour before #913, waiting only for this preset's own requests.
     *
     * @returns A promise settling when the revocation settled, or null when
     *   none was sent.
     */
    function revoke(): Promise<void> | null {
        if (!logoutPath) return null;
        const path = logoutPath;
        const { token, user } = state();
        const refreshToken = readRefreshToken();
        if (!withCredentials && token === null && user === null && refreshToken === null) {
            return null;
        }
        const send = (): Promise<unknown> =>
            endedSessionApi(token).post<unknown>(path, { body: refreshBody(refreshToken) });
        if (!withCredentials) return trackRevocation(send);
        const ownRequests = settleWithin([...credentialRequests], LOGOUT_REVOCATION_WAIT_MS);
        return trackRevocation(() =>
            underRefreshLock(async () => {
                await ownRequests;
                return send();
            }, LOGOUT_REVOCATION_WAIT_MS),
        );
    }

    return { revocations, trackCredentialRequest, revokeDiscarded, endedSessionApi, revoke };
}
