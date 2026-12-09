import { SessionSupersededError } from "../http";
import type { RequestAuthContext } from "../http";
import type { RedemptionDeps, SignIn } from "./tempest-auth-sign-in";
import { newLineage, SIGN_IN_PENDING, subjectOf } from "./tempest-auth-support";
import type { ClaimedRedemption } from "./tempest-auth-support";

/** What `createRotation` needs from the preset. */
export interface RotationDeps<TUser, TCredentials> extends RedemptionDeps<TUser> {
    /** The sign-ins an account switch is installed through. */
    signIn: SignIn<TUser, TCredentials>;
}

/** The refreshes of one preset and how the client's `401`s reach them. */
export interface Rotation {
    /** One rotation of the current epoch, what each refresh queue runs. */
    rotate: () => Promise<void>;
    /** The client's `refresh`, see `createRotation`. */
    refreshFor: (context: RequestAuthContext) => Promise<void>;
    /** The client's `onUnauthorized`, see `createRotation`. */
    onUnauthorized: (response: Response, context: RequestAuthContext) => Promise<void>;
    /** Whether a rotation is in flight now. */
    rotating: () => boolean;
}

/**
 * Bind the refreshes of one `createTempestAuth` preset: the rotation each
 * epoch's refresh queue runs, the redemption under the refresh lock, and the
 * `refresh` and `onUnauthorized` the client calls on a `401`.
 *
 * @param deps - The preset's configuration, client, session, locks and
 *   sign-ins.
 * @returns The bound rotation.
 */
export function createRotation<TUser, TCredentials>(
    deps: RotationDeps<TUser, TCredentials>,
): Rotation {
    const {
        api,
        refreshPath,
        parseTokens,
        refreshBody,
        state,
        getToken,
        slots,
        session,
        locks,
        revocation,
        signIn,
    } = deps;
    const { readRefreshToken, writeRefreshToken, writeLineage, heldRefreshToken } = slots;
    const { epoch, refresh, followSharedSession, endSession } = session;
    const { underRefreshLock, claimSignIn, awaitSignIn } = locks;
    const { trackCredentialRequest, revokeDiscarded } = revocation;
    const { trackSignIn, replaceSession, awaitLogins } = signIn;
    const rotatingEpochs = new Set<number>();

    /**
     * Perform one refresh for the epoch that is current when it starts.
     *
     * Checked again after the round trip, on success and on failure alike: a
     * refresh that fails after `logout()` + `login(B)` must not reach
     * `onUnauthorized` either, or it would end B's session.
     *
     * Before the request, and again before installing its result, the stored
     * session is compared with the one this tab holds, see
     * `followSharedSession`. When another tab rotated the same account, its
     * tokens are adopted and nothing is redeemed: the replay goes out with
     * them. When another tab signed out, or signed in as someone else, nothing
     * is redeemed either — the refresh token in storage is not this session's
     * (#524) — and the call rejects as superseded.
     *
     * With `storage: "local"` the redemption runs under a Web Lock shared by
     * every tab of the origin, see `underRefreshLock`; the comparison with the
     * stored session happens once the lock is held, so a tab that waited
     * behind another tab's rotation adopts its tokens instead of presenting
     * the refresh token that rotation just spent.
     *
     * A redemption that brought another account's token (see `redeem`) is
     * installed here, after the lock is released, as a sign-in: the switch
     * waits on `onSessionEnd` and loads the user, and neither belongs inside
     * the window in which every other tab waits to redeem. The epoch is read
     * again once the lock settled and before that switch: a `logout()` or
     * `login()` landing between the end of the lock callback and the
     * settlement of `navigator.locks.request()` wins, and the redemption is
     * discarded — revoked in body mode — instead of overwriting it (#591).
     * Chromium, Firefox and WebKit were measured settling the request before
     * the next task, so the window is at most a few microtasks there; the
     * check costs nothing and does not depend on that order.
     *
     * A switch keeps the sign-in lock its redemption claimed until it is
     * installed, see `claimSignIn`. A rotation that finds another tab's
     * sign-in holding it waits for that sign-in and tries once more, which
     * follows the session it installed; a second wait gives up as superseded
     * (#594).
     *
     * An explicit `login()` in flight wins over the switch (#595, decided by
     * the owner on 14/11/2026): the switch is discarded the same way, so the
     * user ends on the account they asked for. Before, the switch moved the
     * epoch first and the `login()` that landed after it was the one discarded
     * as superseded. Only `login()` counts — `restore()` and another switch are
     * not the user asking for an account — and only while it is in flight: a
     * switch already tearing down when `login()` starts is superseded by that
     * login's own epoch move.
     *
     * @throws {SessionSupersededError} When the epoch changed during the call,
     *   another tab ended or replaced the session, or a `login()` was in
     *   flight when the redemption brought another account.
     */
    async function rotate(): Promise<void> {
        const before = getToken();
        const started = epoch();
        rotatingEpochs.add(started);
        let outcome: Awaited<ReturnType<typeof redeem>>;
        try {
            outcome = await underRefreshLock(() => redeem(before));
            if (outcome === SIGN_IN_PENDING) {
                await awaitSignIn();
                outcome = await underRefreshLock(() => redeem(before));
            }
        } finally {
            rotatingEpochs.delete(started);
        }
        if (outcome === SIGN_IN_PENDING) throw new SessionSupersededError();
        if (!outcome) return;
        const switched = outcome;
        try {
            if (epoch() !== started || signIn.explicitLogins() > 0) {
                revokeDiscarded(switched.token ?? null, switched.refreshToken);
                throw new SessionSupersededError();
            }
            await trackSignIn(replaceSession(switched));
        } finally {
            switched.release();
        }
    }

    /**
     * The body of one rotation, run under the refresh lock.
     *
     * A tab that held no session when the rotation was asked for — the boot
     * `refresh()` — and finds one installed once the lock is held was restored
     * by another tab while it waited: that is the outcome it asked for, so it
     * resolves without redeeming.
     *
     * A redemption that installs a session where none was held is a sign-in,
     * not a rotation, so it mints a lineage before the token is installed —
     * the same order as `login()`, so every store listener reads the new key.
     * Without it every restored session shared one `sessionKey()` (#561). A
     * second tab is never told about a switch by it: one restoring at the
     * same time either finds this session once it holds the refresh lock and
     * adopts it, lineage included, or — without the lock — holds no session
     * yet, so following this one ends nothing and runs no `onSessionEnd`.
     *
     * A redemption whose token names another subject than the token held —
     * both JWTs with a `sub` — is not a rotation either: the refresh cookie
     * was replaced by another account's sign-in, an OAuth callback or a tab
     * with `storage: "session"`. Until 0.83.0 it was installed under the held
     * lineage, so `sessionKey()` answered A's key for B, the store kept A's
     * user next to B's token and the request of A that triggered the refresh
     * was replayed as B (#579). It is handed back to `rotate()` uninstalled,
     * which switches accounts. Opaque tokens, or a JWT without `sub`, carry no
     * subject to compare and keep counting as a rotation.
     *
     * @param before - The access token held when the rotation was asked for.
     * @returns The redemption, when it belongs to another account; null when
     *   it was installed as a rotation or nothing was redeemed.
     * @throws {SessionSupersededError} See `rotate()`.
     */
    async function redeem(
        before: string | null,
    ): Promise<ClaimedRedemption | null | typeof SIGN_IN_PENDING> {
        const release = await claimSignIn();
        if (!release) return SIGN_IN_PENDING;
        let claimed = false;
        try {
            const held = before !== null || state().user !== null || heldRefreshToken() !== null;
            const followed = followSharedSession();
            if (!held && getToken() !== null) return null;
            if (!followed.continues) throw new SessionSupersededError();
            if (getToken() !== before) return null;
            const started = epoch();
            let data: unknown;
            try {
                data = await trackCredentialRequest(
                    api.post<unknown>(refreshPath, {
                        body: refreshBody(readRefreshToken()),
                        skipAuth: true,
                    }),
                );
            } catch (error) {
                if (epoch() !== started) throw new SessionSupersededError();
                throw error;
            }
            const { token, refreshToken } = parseTokens(data);
            if (epoch() !== started || !followSharedSession().continues) {
                revokeDiscarded(token ?? null, refreshToken);
                throw new SessionSupersededError();
            }
            const previous = subjectOf(before);
            const next = subjectOf(token);
            if (previous !== null && next !== null && previous !== next) {
                claimed = true;
                return { data, token, refreshToken, release };
            }
            if (!held) writeLineage(newLineage());
            state().setToken(token);
            if (refreshToken) writeRefreshToken(refreshToken);
            return null;
        } finally {
            if (!claimed) release();
        }
    }

    /**
     * Whether a `401` must be left alone: no refresh, no ending the session.
     *
     * Two cases, both of the current epoch: an attempt that carried no token
     * while a session is now installed (it left before the sign-in, and
     * refreshing or ending the new session for it would punish the wrong
     * session); and an attempt whose token the session has since rotated past
     * (the rotation it would trigger already happened).
     *
     * @param context - The attempt's credential.
     * @returns Whether the attempt is stale within the current session.
     */
    function staleWithinSession(context: RequestAuthContext): boolean {
        const current = getToken();
        if (current === null) return false;
        return context.token === null || context.token !== current;
    }

    /**
     * Whether nothing could make a tokenless `401` worth a refresh: no access
     * token and no stored refresh token.
     *
     * With `withCredentials`, the refresh would otherwise be answered by an
     * HttpOnly cookie the client cannot see or clear — after `logout()`, that
     * signed the previous account back in for whoever used the browser next
     * (#474). A `login()` in flight does not count as a session either: the
     * cookie a refresh would present during it is still the ended account's
     * (#496). Restoring a session from the cookie is an explicit `refresh()`,
     * typically at boot, which this does not touch.
     *
     * @returns Whether no session is installed.
     */
    function signedOut(): boolean {
        return getToken() === null && readRefreshToken() === null;
    }

    /**
     * The `refresh` the client calls on a `401`.
     *
     * - An attempt from an ended epoch is refused rather than replayed as
     *   whoever is signed in now.
     * - A token this session already rotated past: the replay just picks up the
     *   new one — no second refresh.
     * - No token, while a session is now installed: the `401` surfaces as is.
     * - No token, and no session installed: joins this epoch's refresh when
     *   one is already in flight — the boot `refresh()` restoring a session
     *   from the cookie, which the request then replays under; otherwise waits
     *   for a `login()` in flight and replays with its token, see
     *   `awaitLogins`; otherwise surfaces the `401` as is, see `signedOut`.
     * - Otherwise: join or start this epoch's refresh. When the epoch moved
     *   while it ran — the redemption brought another account and switched to
     *   it (#579) — the request belonged to the session that ended, and is
     *   refused rather than replayed as the new account.
     *
     * A tokenless request replayed with the token of a `login()` in flight
     * disagrees on purpose with the client's `retry`, which refuses the same
     * shape (#655). The rule (#657): a replay may gain a credential the
     * attempt never carried only through a `401`, which says the anonymous
     * request did nothing and needs a session; a `retry` failure says nothing
     * about credentials and may have been acted on. An attempt that carried a
     * token never replays under another session on either path.
     *
     * @param context - The credential and epoch the rejected attempt left with.
     * @throws {SessionSupersededError} When the attempt belongs to an ended
     *   session, or the session changed during the refresh.
     */
    async function refreshFor(context: RequestAuthContext): Promise<void> {
        if (context.epoch !== null && context.epoch !== epoch()) throw new SessionSupersededError();
        if (staleWithinSession(context)) {
            if (context.token === null) throw new Error("anonymous 401 under a live session");
            return;
        }
        if (context.token === null && signedOut()) {
            if (rotatingEpochs.has(epoch())) return refresh();
            return awaitLogins();
        }
        const started = epoch();
        await refresh();
        if (epoch() !== started) throw new SessionSupersededError();
    }

    /**
     * The client's `onUnauthorized`: end the session only when the `401` is the
     * current session's own.
     *
     * The replay after a refresh is checked here too — it can come back `401`
     * after the user signed out and another account signed in, and ending the
     * session then would sign the new account out. A tokenless `401` with no
     * session installed ends nothing either: there is no session to end, and
     * ending "nothing" used to move the epoch and supersede the boot
     * `refresh()` in flight. Neither does a `401` from a session another tab
     * already ended or replaced: ending it here would clear that tab's new
     * session from the shared storage.
     *
     * @param context - The credential and epoch of the attempt that failed.
     * @throws {SessionSupersededError} When that attempt belongs to an ended
     *   session, here or in another tab.
     */
    async function onUnauthorized(_response: Response, context: RequestAuthContext): Promise<void> {
        if (context.epoch !== null && context.epoch !== epoch()) throw new SessionSupersededError();
        if (!followSharedSession().continues) throw new SessionSupersededError();
        if (staleWithinSession(context)) return;
        if (context.token === null && signedOut()) return;
        await endSession();
    }

    return { rotate, refreshFor, onUnauthorized, rotating: () => rotatingEpochs.size > 0 };
}
