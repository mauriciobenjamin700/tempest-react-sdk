import { sdkApiError } from "../http/sdk-error";
import { AUTH_SESSION_ERROR_MESSAGES } from "../i18n/messages/auth-session-error";
import { isDevBuild } from "../utils/dev-mode";
import { decodeJWT } from "./jwt";
import type { TempestTokenResponse } from "./tempest-auth-types";

/**
 * How long `login()` waits for pending `logoutPath` revocations, and how long a
 * cookie-mode revocation waits for the login or refresh responses still in
 * flight when `logout()` ran, before going ahead anyway.
 *
 * A bound, not a guess at latency: a fetcher that ignores abort, or a backend
 * that never answers, would otherwise leave the next `login()` waiting forever.
 * Ten seconds is past any healthy round trip and short enough that a stuck
 * revocation costs a slow sign-in, not a dead one.
 */
export const LOGOUT_REVOCATION_WAIT_MS = 10_000;

/**
 * How long a refresh waits for another tab's refresh to release the
 * origin-wide refresh lock before redeeming without it.
 *
 * The same reasoning as {@link LOGOUT_REVOCATION_WAIT_MS}: past any healthy
 * round trip, and a bound so that a tab stuck holding the lock costs a
 * duplicate redemption, not a request that never settles.
 */
export const REFRESH_LOCK_WAIT_MS = 10_000;

/**
 * What a redemption made under the refresh lock answers when another tab's
 * sign-in holds the sign-in lock: that sign-in already redeemed the stored
 * refresh token and has not installed what it got yet, so the token in
 * storage is spent.
 */
export const SIGN_IN_PENDING = "sign-in-pending";

/**
 * Wait until every promise settled, or until `ms` passed, whichever is first.
 *
 * @param pending - What to wait for; rejections count as settled.
 * @param ms - The bound.
 * @returns A promise that always resolves.
 */
export function settleWithin(pending: readonly Promise<unknown>[], ms: number): Promise<void> {
    if (pending.length === 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, ms);
        void Promise.allSettled(pending).then(() => {
            clearTimeout(timer);
            resolve();
        });
    });
}

/**
 * Mint the identifier of a new session lineage: one per successful `login()`,
 * kept across every rotation of that session, see `createTempestAuth`.
 *
 * It only has to tell two sign-ins apart, never to resist guessing — it guards
 * nothing on the server and is readable by any script of the origin anyway. So
 * the fallback for a page without `crypto.randomUUID` (served over plain http,
 * where the browser withholds it) is a timestamp plus `Math.random`, not an
 * error.
 *
 * @returns A fresh lineage identifier.
 */
export function newLineage(): string {
    const host = globalThis.crypto as Partial<Crypto> | undefined;
    if (typeof host?.randomUUID === "function") return host.randomUUID();
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * The store names already warned about cookie mode without `logoutPath`, so a
 * hot-module reload that rebuilds the preset does not repeat the warning.
 */
const warnedCookieWithoutLogout = new Set<string>();

/**
 * Warn, in a dev build and once per store, that cookie mode has no
 * `logoutPath` (#531).
 *
 * `logout()` cannot reach an HttpOnly refresh cookie, so without a revocation
 * the cookie stays redeemable and the boot `refresh()` of the next page load
 * signs the account that just signed out back in — for whoever uses the
 * browser next. Measured with the `cookieBackend` of
 * `create-tempest-auth.cookie.test.ts`: login, `logout()`, a new preset and
 * `refresh()` restore `A-tok-cookie-1`.
 *
 * A warning, not a requirement. Requiring `logoutPath` would break every app
 * whose backend cannot revoke — the tempest-fastapi-sdk mounts no logout route
 * with stateless refresh tokens — and would not close the hole for them
 * either: a route that answers `404` revokes nothing. Refusing the boot
 * `refresh()` after a logout would break the sign-ins that set the cookie
 * outside `login()`, such as an OAuth callback. Only the backend can end the
 * cookie; this makes the missing half visible while the app is being built.
 *
 * @param storeName - The preset's persist key.
 */
export function warnCookieWithoutLogout(storeName: string): void {
    if (!isDevBuild() || warnedCookieWithoutLogout.has(storeName)) return;
    warnedCookieWithoutLogout.add(storeName);
    console.warn(
        "[tempest-react-sdk] createTempestAuth: withCredentials is set without logoutPath. " +
            "logout() cannot clear the HttpOnly refresh cookie, so the next refresh() — the " +
            "boot restore — signs the same account back in. Pass logoutPath (the backend's " +
            "cookie logout route) so the server revokes it.",
    );
}

/**
 * The account an access token was issued to: the `sub` claim of a JWT.
 *
 * Read without verifying the signature, which is fine for what it decides —
 * whether a redemption continued this session or brought another account's.
 * Forging a token would only make the client end its own session; the server
 * still verifies every token it receives.
 *
 * @param token - The access token.
 * @returns The subject, or null for an opaque token or a JWT without `sub`.
 */
export function subjectOf(token: string | null): string | null {
    if (!token) return null;
    try {
        const { sub } = decodeJWT(token).payload;
        return typeof sub === "string" && sub !== "" ? sub : null;
    } catch {
        return null;
    }
}

/**
 * What a credential request brought back: the raw response, for `parseUser`,
 * and the tokens `parseTokens` read from it.
 */
export interface Redemption {
    data: unknown;
    token: string;
    refreshToken: string | undefined;
}

/**
 * A redemption on its way to be installed as a sign-in, holding the sign-in
 * lock until `release` is called.
 */
export interface ClaimedRedemption extends Redemption {
    release: () => void;
}

/**
 * Read the tokens of a Tempest FastAPI SDK login or refresh response, the
 * default of `parseTokens`.
 *
 * A cast, not a check: whatever it returns goes through {@link checkedTokens}
 * before anything is installed, the same as a custom `parseTokens`.
 *
 * @param data - The response body.
 * @returns The access token and, when the body carries one, the refresh token.
 */
export function defaultParseTokens(data: unknown): { token: string; refreshToken?: string } {
    const d = (data ?? {}) as TempestTokenResponse;
    return { token: d.access_token, refreshToken: d.refresh_token };
}

/**
 * The `code` of the error a login or refresh response without a usable
 * access token rejects with, see {@link checkedTokens}.
 */
export const INVALID_TOKEN_RESPONSE = "INVALID_TOKEN_RESPONSE";

/**
 * Refuse the tokens a credential response brought unless they can be
 * installed: an access token that is a non-empty string, and a refresh token
 * that is a string or absent.
 *
 * Every sign-in and rotation installs what `parseTokens` returns, and the
 * session checks read `getToken() !== null` as signed in. Up to 0.103.0 a
 * `200` without `access_token` installed `undefined`, which that check reads
 * as a session: `sessionKey()` minted a key for nobody, the refresh token the
 * body carried was stored, and a refresh replayed the request with no bearer
 * (#914, measured with `npx vitest run
 * src/auth/create-tempest-auth.malformed-response.test.ts` on f0a1e5fc).
 * Checked on the parsed result rather than inside `defaultParseTokens`, so a
 * custom `parseTokens` — typed `string`, but free to return anything at
 * runtime — is held to the same rule.
 *
 * A `null` refresh token counts as absent: a backend that keeps the refresh
 * token in a cookie may still serialize the field. Status `502` because the
 * client got a success it cannot use from the server it talks to — the
 * meaning of a bad gateway — and a `200` would read as success to an app that
 * maps errors by status.
 *
 * @param tokens - What `parseTokens` returned.
 * @returns The same tokens, with a `null` refresh token turned into absent.
 * @throws {TempestApiError} Status `502`, code
 *   {@link INVALID_TOKEN_RESPONSE}, when the tokens cannot be installed.
 */
export function checkedTokens(tokens: { token: unknown; refreshToken?: unknown }): {
    token: string;
    refreshToken?: string;
} {
    const { token, refreshToken } = tokens;
    const refreshUsable =
        refreshToken === undefined || refreshToken === null || typeof refreshToken === "string";
    if (typeof token !== "string" || token === "" || !refreshUsable) {
        throw sdkApiError(
            { status: 502, code: INVALID_TOKEN_RESPONSE },
            AUTH_SESSION_ERROR_MESSAGES,
            "tempest.error.invalidTokenResponse",
        );
    }
    return typeof refreshToken === "string" ? { token, refreshToken } : { token };
}
