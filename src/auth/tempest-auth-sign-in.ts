import { SessionSupersededError } from "../http";
import type { ApiClient } from "../http";
import type { AuthState } from "./create-auth-store";
import type { AuthLocks } from "./tempest-auth-locks";
import type { Revocation } from "./tempest-auth-revocation";
import type { SessionLifecycle } from "./tempest-auth-session";
import type { SessionSlots } from "./tempest-auth-storage";
import { LOGOUT_REVOCATION_WAIT_MS, newLineage, settleWithin } from "./tempest-auth-support";
import type { Redemption } from "./tempest-auth-support";
import type { CreateTempestAuthOptions } from "./tempest-auth-types";

/**
 * What every redemption of a preset needs — a sign-in and a rotation alike —
 * built once by `createTempestAuth` and shared by `createSignIn` and
 * `createRotation`.
 */
export interface RedemptionDeps<TUser> {
    /** The preset's client. */
    api: ApiClient;
    /** The refresh route. */
    refreshPath: string;
    /** Reads the tokens of a login or refresh response, already held to `checkedTokens`. */
    parseTokens: (data: unknown) => { token: string; refreshToken?: string };
    /** Builds the refresh body from a refresh token. */
    refreshBody: (refreshToken: string | null) => unknown;
    /** The store's current state. */
    state: () => AuthState<TUser>;
    /** The access token held now. */
    getToken: () => string | null;
    /** The refresh-token and lineage keys. */
    slots: SessionSlots<TUser>;
    /** The session epoch and the ways a session ends. */
    session: SessionLifecycle<TUser>;
    /** The refresh and sign-in locks. */
    locks: AuthLocks;
    /** The `logoutPath` revocations. */
    revocation: Revocation;
}

/** What `createSignIn` needs from the preset. */
export interface SignInDeps<TUser>
    extends RedemptionDeps<TUser>, Pick<CreateTempestAuthOptions<TUser>, "mePath" | "parseUser"> {
    /** The login route. */
    loginPath: string;
}

/** The sign-ins of one preset: `login()`, `restore()` and an account switch. */
export interface SignIn<TUser, TCredentials> {
    /** The preset's `login()`. */
    login: (credentials: TCredentials) => Promise<TUser | null>;
    /** The preset's `restore()`. */
    restore: () => Promise<TUser | null>;
    /** Track a sign-in so a tokenless `401` waits for it. */
    trackSignIn: (run: Promise<TUser | null>) => Promise<TUser | null>;
    /** Install accepted credentials as a new sign-in. */
    replaceSession: (accepted: Redemption) => Promise<TUser | null>;
    /** Settle a tokenless `401` that arrived while a sign-in was in flight. */
    awaitLogins: () => Promise<void>;
    /** How many sign-ins are in flight now. */
    pending: () => number;
    /** How many explicit `login()` calls are in flight now. */
    explicitLogins: () => number;
}

/**
 * Bind the sign-ins of one `createTempestAuth` preset: `login()`, `restore()`,
 * and the installation every sign-in — an account switch a refresh brought
 * included — ends in.
 *
 * @param deps - The preset's configuration, client, session and locks.
 * @returns The bound sign-ins.
 */
export function createSignIn<TUser, TCredentials>(
    deps: SignInDeps<TUser>,
): SignIn<TUser, TCredentials> {
    const {
        api,
        loginPath,
        refreshPath,
        mePath,
        parseTokens,
        parseUser,
        refreshBody,
        state,
        getToken,
        slots,
        session,
        locks,
        revocation,
    } = deps;
    const { readRefreshToken, writeRefreshToken, writeLineage } = slots;
    const { epoch, hooksRunning, finish, followSharedSession } = session;
    const { underRefreshLock, claimSignIn, awaitSignIn } = locks;
    const { revocations, trackCredentialRequest, revokeDiscarded, revoke } = revocation;
    const loginsInFlight = new Set<Promise<unknown>>();
    let explicitLogins = 0;

    /**
     * Load the current user, without letting a `401` end the session.
     *
     * `skipAuthRetry` is what keeps this one client honest: the call is
     * authenticated, but a `401` here surfaces instead of triggering a refresh
     * and `onUnauthorized`. That was the behaviour of the throwaway client this
     * used to build per invocation, and it is the reason the preset needed
     * three clients before 0.66.0.
     *
     * Bound to the epoch current when the request leaves, like `rotate()`: a
     * profile that resolves after `logout()` — or after `logout()` +
     * `login(B)` — is discarded instead of written next to B's token, and the
     * `login()` that asked for it rejects as superseded (#473).
     *
     * Before the profile is written, the shared storage is followed (#544).
     * The write persists the whole `{ user, token }` this tab holds, so a tab
     * that had not yet seen another account's sign-in used to overwrite it
     * with its own token next to that account's refresh token — and the
     * other tab, following the write, paired that refresh token with this
     * account's user. Following first turns that into a session ended
     * elsewhere, and the profile is discarded.
     *
     * A failed request follows the shared storage too, before the error
     * surfaces: the caller undoes a sign-in whose user failed to load
     * (#748), and that undo revokes and clears whatever the storage holds.
     * When another tab signed in meanwhile and its storage event had not
     * reached this tab yet, the undo used to send that account's refresh
     * token to `logoutPath` next to this account's bearer and sign it out of
     * every tab (security audit run-19, a regression of #752). Following
     * first turns that into a session ended elsewhere, and the failure into
     * {@link SessionSupersededError}, which the undo leaves alone.
     *
     * Bound to the session, not to the token the request carried: a token
     * that changed because another tab rotated the same session still
     * belongs to this user, and discarding the profile then would fail a
     * sign-in that succeeded.
     *
     * @throws {SessionSupersededError} When the epoch changed while the
     *   request was in flight, on success and on failure alike, or another
     *   tab ended or replaced the session.
     */
    async function fetchUser(): Promise<TUser | null> {
        if (!mePath) return state().user;
        const started = epoch();
        let user: TUser;
        try {
            user = await api.get<TUser>(mePath, { skipAuthRetry: true });
        } catch (error) {
            if (epoch() !== started || !followSharedSession().continues) {
                throw new SessionSupersededError();
            }
            throw error;
        }
        if (epoch() !== started || !followSharedSession().continues) {
            throw new SessionSupersededError();
        }
        state().setUser(user);
        return user;
    }

    /**
     * Authenticate and install the new session.
     *
     * The previous session ends only once the new credentials are accepted: a
     * login that fails leaves it, and the refresh it may have in flight,
     * untouched. When one was live, `onSessionEnd` runs with `"switch"` before
     * the new tokens are installed — see the option for why that order. A
     * `logout()` still tearing down is awaited the same way, so the new
     * account's state never starts before the previous one's teardown ended.
     * Never call it from inside `onSessionEnd`: it would wait on that hook.
     * Every `logoutPath` revocation still in flight is awaited before the
     * request leaves — at most {@link LOGOUT_REVOCATION_WAIT_MS} — so a
     * cookie-clearing response cannot land after the new account's cookies.
     *
     * Counted in `explicitLogins` from the call until it settles: while it is
     * in flight, a refresh that redeems another account discards that switch
     * instead of installing it, see `rotate` (#595).
     *
     * @param credentials - Sent as the login body.
     * @returns The user of the new session, or null.
     * @throws {SessionSupersededError} When a `logout()` or another `login()`
     *   moved the session while this one was in flight — during its request,
     *   during the teardown or while `mePath` was loading the user; the new
     *   tokens, or the user, are discarded.
     */
    async function login(credentials: TCredentials): Promise<TUser | null> {
        explicitLogins += 1;
        try {
            if (revocations.size > 0) {
                await settleWithin([...revocations], LOGOUT_REVOCATION_WAIT_MS);
            }
            return await trackSignIn(signIn(credentials));
        } finally {
            explicitLogins -= 1;
        }
    }

    /**
     * Redeem the refresh credential as a new sign-in, see
     * `TempestAuth.restore`. Waits on pending revocations and is tracked like
     * `login()`, so a tokenless `401` during it replays with its token.
     *
     * @returns The user of the new session, or null.
     * @throws {SessionSupersededError} See `TempestAuth.restore`.
     */
    async function restore(): Promise<TUser | null> {
        if (revocations.size > 0) await settleWithin([...revocations], LOGOUT_REVOCATION_WAIT_MS);
        return trackSignIn(restoreSession());
    }

    /**
     * Track a sign-in in `loginsInFlight` until it settles, so a tokenless
     * `401` during it waits for it and replays with the token it installs,
     * see `awaitLogins`.
     *
     * @param run - The sign-in.
     * @returns The same sign-in's result.
     */
    async function trackSignIn(run: Promise<TUser | null>): Promise<TUser | null> {
        loginsInFlight.add(run);
        try {
            return await run;
        } finally {
            loginsInFlight.delete(run);
        }
    }

    /**
     * The body of `restore()`: the redemption runs under the refresh lock, as
     * every redemption does, then the result replaces the held session. The
     * sign-in lock is claimed before the request and held until
     * `replaceSession` settled; when another tab's sign-in holds it, nothing is
     * redeemed and that sign-in is adopted instead, see `adoptSignIn` (#594).
     *
     * Nothing held is revoked, unlike `login()`: in body mode the refresh
     * token held is the one just redeemed, and presenting a spent token to a
     * backend with reuse detection would revoke the new one with it.
     *
     * @returns The user of the new session, or null.
     * @throws {SessionSupersededError} See `TempestAuth.restore`.
     */
    async function restoreSession(): Promise<TUser | null> {
        const started = epoch();
        const outcome = await underRefreshLock(async () => {
            const release = await claimSignIn();
            if (!release) return null;
            try {
                const data = await trackCredentialRequest(
                    api.post<unknown>(refreshPath, {
                        body: refreshBody(readRefreshToken()),
                        skipAuth: true,
                    }),
                );
                return { data, release };
            } catch (error) {
                release();
                throw error;
            }
        });
        if (!outcome) return adoptSignIn(started);
        try {
            const { token, refreshToken } = parseTokens(outcome.data);
            if (epoch() !== started) {
                revokeDiscarded(token ?? null, refreshToken);
                throw new SessionSupersededError();
            }
            return await replaceSession({ data: outcome.data, token, refreshToken });
        } finally {
            outcome.release();
        }
    }

    /**
     * Settle a `restore()` that found another tab's sign-in holding the
     * sign-in lock (#594): that sign-in already redeemed the stored refresh
     * token, and redeeming again would present a spent one. Waits for it to
     * be installed, then follows the shared storage — the session held here,
     * if any, ends with `onSessionEnd` `"switch"` and `elsewhere: true` — and
     * resolves with the user that sign-in stored, loading it when it stored
     * none.
     *
     * @param started - The epoch current when `restore()` was called.
     * @returns The user of the adopted session, or null.
     * @throws {SessionSupersededError} When this tab's session moved while it
     *   waited, or the other sign-in left no session to adopt — it was
     *   superseded or signed out.
     */
    async function adoptSignIn(started: number): Promise<TUser | null> {
        await awaitSignIn();
        if (epoch() !== started) throw new SessionSupersededError();
        const followed = followSharedSession();
        await followed.done.catch(() => undefined);
        if (getToken() === null) throw new SessionSupersededError();
        const user = state().user;
        return user !== null ? user : fetchUser();
    }

    /**
     * The body of `login()`, tracked in `loginsInFlight` by its caller so a
     * tokenless `401` during the sign-in waits for it and replays with the
     * token it installs, see `awaitLogins`. Tracking starts only after a
     * pending revocation settled. The session it replaces has its refresh
     * token revoked in body mode.
     *
     * @param credentials - Sent as the login body.
     * @returns The user of the new session, or null.
     * @throws {SessionSupersededError} See `login()`.
     */
    async function signIn(credentials: TCredentials): Promise<TUser | null> {
        const started = epoch();
        const data = await trackCredentialRequest(
            api.post<unknown>(loginPath, {
                body: credentials,
                skipAuth: true,
            }),
        );
        const { token, refreshToken } = parseTokens(data);
        if (epoch() !== started) {
            revokeDiscarded(token ?? null, refreshToken);
            throw new SessionSupersededError();
        }
        revokeDiscarded(getToken(), readRefreshToken() ?? undefined);
        return replaceSession({ data, token, refreshToken });
    }

    /**
     * Install accepted credentials as a new sign-in — `login()`, `restore()`
     * and a refresh that redeemed another account all end here.
     *
     * The held session, when there is one, ends with `"switch"` and its hook
     * is awaited before the new tokens are installed, see `onSessionEnd`.
     * Then a lineage is minted before the token, so every store listener
     * reads the new key, and the user is loaded: embedded by `parseUser`, or
     * from `mePath`.
     *
     * A sign-in whose user fails to load from `mePath` is undone before the
     * error surfaces (#748): the refresh token it brought is revoked, the
     * store is cleared and `onSessionEnd` runs `"expired"` for it, since its
     * token already reached the store's listeners. Up to 0.92.0 the caller
     * got the rejection while the new token stayed installed next to a `null`
     * user — `isAuthenticated` was `true` for nobody, and a guard that checks
     * only the token let the app in. A {@link SessionSupersededError} is left
     * alone: whoever moved the session owns what is installed now.
     *
     * A `parseUser` that throws is undone the same way (#914). Up to 0.103.0
     * it ran outside the `try`, after the token and the refresh token were
     * installed, so a consumer's schema rejecting the embedded user left
     * exactly the half-installed session #748 undoes for `mePath`. It runs
     * synchronously in the task that installed the tokens, before any
     * `storage` event can be delivered, so what the undo revokes and clears
     * is still this sign-in's own session — the guarantee `fetchUser` gets by
     * following the shared storage before it rejects.
     *
     * @param accepted - The credentials and the response they came in.
     * @returns The user of the new session, or null.
     * @throws {SessionSupersededError} When the session moved during the
     *   teardown or while the user was loading.
     * @throws The `parseUser` or `mePath` error, once the sign-in was undone.
     */
    async function replaceSession(accepted: Redemption): Promise<TUser | null> {
        const { done } = finish("switch");
        const mine = epoch();
        await done.catch(() => undefined);
        if (epoch() !== mine) throw new SessionSupersededError();
        writeLineage(newLineage());
        state().setToken(accepted.token);
        writeRefreshToken(accepted.refreshToken ?? null);
        try {
            const embedded = parseUser?.(accepted.data);
            if (embedded != null) {
                state().setUser(embedded);
                return embedded;
            }
            return await fetchUser();
        } catch (error) {
            if (!(error instanceof SessionSupersededError)) await undoSignIn();
            throw error;
        }
    }

    /**
     * End a sign-in whose user could not be loaded, see `replaceSession`.
     *
     * Same steps as `logout()` — revoke, then clear and run `onSessionEnd` —
     * with `"expired"`, because the client ends it on its own, and without
     * `redirectTo`: the `login()` caller is the one handling the failure.
     * Waits for the hook, so the store is clean and the teardown done when
     * the sign-in rejects.
     *
     * Reached only after `fetchUser` followed the shared storage and found
     * the sign-in still there, within the same task: what `revoke()`
     * reads and `finish()` clears is this sign-in's own session, never one
     * another tab installed. Or, for a `parseUser` that threw, within the
     * task that installed the sign-in, which no `storage` event interrupts.
     */
    async function undoSignIn(): Promise<void> {
        const revocation = revoke();
        const { done } = finish("expired");
        await Promise.all([revocation, done.catch(() => undefined)]);
    }

    /**
     * Settle a tokenless `401` that arrived with no session installed while a
     * `login()` is in flight: wait for every login in flight, then let the
     * request replay when one of them installed a token.
     *
     * No refresh is sent. In cookie mode one would present whatever cookie
     * the browser holds — after `logout()` without a working `logoutPath`,
     * the previous account's: a failed login then left the client signed in
     * as that account, and a successful one could have its cookie overwritten
     * by the refresh's late `Set-Cookie` (#496).
     *
     * Skipped while an `onSessionEnd` hook runs: an account switch waits on
     * that hook, so a hook awaiting `auth.api` would wait on itself.
     *
     * @throws {Error} When no login is in flight, a hook is running, or every
     *   login settled without installing a token — the `401` surfaces as is.
     */
    async function awaitLogins(): Promise<void> {
        if (loginsInFlight.size > 0 && hooksRunning() === 0) {
            await Promise.allSettled([...loginsInFlight]);
            if (getToken() !== null) return;
        }
        throw new Error("anonymous 401 with no session");
    }

    return {
        login,
        restore,
        trackSignIn,
        replaceSession,
        awaitLogins,
        pending: () => loginsInFlight.size,
        explicitLogins: () => explicitLogins,
    };
}
