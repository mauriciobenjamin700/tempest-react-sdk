import type { ApiClient } from "../http";
import type { AuthState, createAuthStore } from "./create-auth-store";
import { createRefreshQueue } from "./refresh-queue";
import type { SessionSlots } from "./tempest-auth-storage";
import type { CreateTempestAuthOptions, TempestSessionEnd } from "./tempest-auth-types";

/** What `createSessionLifecycle` needs from the preset. */
export interface SessionLifecycleDeps<TUser> extends Pick<
    CreateTempestAuthOptions<TUser>,
    "onSessionEnd" | "redirectTo"
> {
    /** The preset's store. */
    useAuthStore: ReturnType<typeof createAuthStore<TUser>>;
    /** The store's current state. */
    state: () => AuthState<TUser>;
    /** The refresh-token and lineage keys. */
    slots: SessionSlots<TUser>;
    /** A client bound to an ended session's token, for `onSessionEnd`. */
    endedSessionApi: (token: string | null) => ApiClient;
    /** The `logoutPath` revocation of the session about to end. */
    revoke: () => Promise<void> | null;
    /** One rotation of the current epoch, what each refresh queue runs. */
    rotate: () => Promise<void>;
}

/** The session epoch of one preset and every way a session ends. */
export interface SessionLifecycle<TUser> {
    /** The current session epoch. */
    epoch: () => number;
    /** How many `onSessionEnd` hooks are running now. */
    hooksRunning: () => number;
    /** Join or start the current epoch's refresh. */
    refresh: () => Promise<void>;
    /** End the current session, see `createSessionLifecycle`. */
    finish: (reason: TempestSessionEnd<TUser>["reason"]) => {
        live: boolean;
        done: Promise<void>;
    };
    /** Catch up with another tab's write, see `createSessionLifecycle`. */
    followSharedSession: () => { continues: boolean; done: Promise<void> };
    /** The preset's `logout()`. */
    logout: () => Promise<void>;
    /** End the session after the client gave up on it. */
    endSession: () => Promise<void>;
}

/**
 * Bind the session epoch of one `createTempestAuth` preset, its refresh queue,
 * and every way a session ends: `logout()`, the client giving up on it, a
 * sign-in replacing it, and another tab ending or replacing it.
 *
 * The epoch lives here because ending a session is what moves it: every
 * module that installs tokens reads it before and after its round trip, and
 * discards what it brought when the epoch moved.
 *
 * @param deps - The preset's store, storage keys and hooks.
 * @returns The bound lifecycle.
 */
export function createSessionLifecycle<TUser>(
    deps: SessionLifecycleDeps<TUser>,
): SessionLifecycle<TUser> {
    const {
        useAuthStore,
        state,
        slots,
        endedSessionApi,
        revoke,
        onSessionEnd,
        redirectTo,
        rotate,
    } = deps;
    const {
        readRefreshToken,
        writeRefreshToken,
        writeLineage,
        readShared,
        heldRefreshToken,
        heldLineage,
        adopt,
    } = slots;
    let epoch = 0;
    let ending: Promise<void> = Promise.resolve();
    let hooksRunning = 0;
    let queue = createRefreshQueue(rotate);

    /**
     * Start a new session epoch: supersede the refresh in flight and give the
     * new epoch a refresh queue of its own, so a `401` under the new session
     * never joins the old session's refresh.
     *
     * The client reads the epoch when each attempt leaves (`getSessionEpoch`),
     * which is what ties a `401` to the session that sent it — no set of
     * tokens to keep, and nothing that grows with the session's length.
     */
    function nextEpoch(): void {
        epoch += 1;
        queue = createRefreshQueue(rotate);
    }

    /**
     * End the current session, synchronously up to the hook.
     *
     * The epoch moves first, so a refresh resolving between here and the hook
     * is already superseded. The hook only runs when there was a session to
     * end — a token, a stored refresh token or a user — which is what keeps a
     * burst of `401`s from running it once per request.
     *
     * With nothing left to end, the caller waits on the teardown already under
     * way (`ending`, which never rejects, so a later no-op does not inherit an
     * old error). Two callers skip that wait while a hook is running, because
     * they may be the hook itself and would wait on their own teardown forever:
     * `endSession` — a hook awaiting `auth.api` goes out tokenless, gets a
     * `401`, and lands here — and a `logout()` with no session left. `login()`
     * (`"switch"`) always waits: the new account's state must not start while
     * the previous one's teardown is still clearing it. A hook awaiting
     * `auth.login()` therefore never settles — misuse the option documents.
     *
     * `"expired"` with nothing live leaves the epoch alone: there is nothing to
     * supersede but a refresh with no session behind it — the boot `refresh()`
     * restoring one from the cookie — and moving the epoch would throw that
     * away. `logout()` and `login()` always move it, since they must supersede
     * such a refresh.
     *
     * The returned `done` is a fresh promise derived from the hook, not the one
     * `ending` holds: a `logout()` nobody awaits still surfaces the hook's error
     * as an unhandled rejection instead of losing it.
     *
     * @param reason - Whether the caller signed out, the client gave up, or a
     *   login replaced the session.
     * @returns Whether a live session ended here, and a promise settling with
     *   the hook.
     */
    function finish(reason: TempestSessionEnd<TUser>["reason"]): {
        live: boolean;
        done: Promise<void>;
    } {
        const { user, token } = state();
        const live = token !== null || user !== null || readRefreshToken() !== null;
        if (live || reason !== "expired") nextEpoch();
        state().logout();
        writeRefreshToken(null);
        writeLineage(null);
        if (!live) {
            const wait = reason === "switch" || hooksRunning === 0;
            return { live, done: wait ? ending : Promise.resolve() };
        }
        return { live, done: runSessionEnd({ reason, user, token, elsewhere: false }) };
    }

    /**
     * Run `onSessionEnd` for a session that just ended, tracked in `ending`
     * and `hooksRunning`.
     *
     * The returned promise is a fresh one derived from the hook, not the one
     * `ending` holds, so a caller that drops it still surfaces the hook's
     * error as an unhandled rejection instead of losing it.
     *
     * @param ended - What ended, minus the client, which is built here.
     * @returns A promise settling with the hook.
     */
    function runSessionEnd(ended: Omit<TempestSessionEnd<TUser>, "api">): Promise<void> {
        if (!onSessionEnd) return Promise.resolve();
        const sessionApi = endedSessionApi(ended.token);
        hooksRunning += 1;
        const run = (async () => {
            try {
                await onSessionEnd({ ...ended, api: sessionApi });
            } finally {
                hooksRunning -= 1;
            }
        })();
        ending = run.then(
            () => undefined,
            () => undefined,
        );
        return run.then(() => undefined);
    }

    /**
     * Catch up with what another tab wrote to the shared storage (#524).
     *
     * Every write this tab makes reaches the storage synchronously, so the
     * stored session differs from the held one only when another tab wrote
     * it. The stored one then wins, without redeeming or clearing anything:
     *
     * - a token of the same **lineage** — the identifier `login()` mints and
     *   every rotation keeps — whether it is the same token (the other tab only
     *   loaded the user) or a new one (it rotated): adopted, the session
     *   continues;
     * - no token, or another lineage: the held session ended elsewhere. The
     *   epoch moves, so nothing in flight from it can install tokens or end
     *   the new session; the stored state is adopted; and `onSessionEnd` runs
     *   with `elsewhere: true` — `"logout"` when no session is left,
     *   `"switch"` when another sign-in is installed, even of the same user.
     *
     * Continuity used to be decided by comparing users, and two sessions whose
     * user had not loaded yet compared equal: a tab whose `login()` was still
     * waiting for `mePath` adopted another account's token as a rotation, and
     * its profile then persisted `{ user: A, token: B }` (#544). Requiring a
     * user would have closed that and turned every rotation of a session
     * without a user model into an account switch; the lineage answers the
     * actual question — is this the same sign-in — for both.
     *
     * A session persisted before lineages existed has none, on either side,
     * and keeps the old rule: the same token, or a token for the same user.
     * No `login()` of this version can produce that state, so a lineage-less
     * session can only have been rotated, never replaced.
     *
     * It never calls `finish()`: that clears the shared keys, which here would
     * erase the other tab's new session — and, with rotating refresh tokens,
     * sign every tab out whenever any tab rotates.
     *
     * The hook's error reaches only the callers that return `done`; the
     * automatic paths drop it.
     *
     * @returns Whether the held session continues, and a promise settling with
     *   the hook when one ran.
     */
    function followSharedSession(): { continues: boolean; done: Promise<void> } {
        const shared = readShared();
        const { user, token } = state();
        if (shared === null) return { continues: true, done: Promise.resolve() };
        const sameUser = JSON.stringify(shared.user) === JSON.stringify(user);
        if (
            shared.token === token &&
            shared.refreshToken === heldRefreshToken() &&
            shared.lineage === heldLineage() &&
            sameUser
        ) {
            return { continues: true, done: Promise.resolve() };
        }
        const sameSession =
            shared.lineage !== null || heldLineage() !== null
                ? shared.lineage === heldLineage()
                : shared.token === token || (token !== null && sameUser);
        const continues = shared.token !== null && sameSession;
        const live = token !== null || user !== null || heldRefreshToken() !== null;
        if (!continues) nextEpoch();
        adopt(shared.refreshToken, shared.lineage);
        useAuthStore.setState({
            user: shared.user,
            token: shared.token,
            isAuthenticated: shared.token !== null,
        });
        if (continues || !live) return { continues, done: Promise.resolve() };
        const reason = shared.token === null ? "logout" : "switch";
        const done = runSessionEnd({ reason, user, token, elsewhere: true });
        void done.catch(() => undefined);
        return { continues, done };
    }

    /**
     * End the session — unless another tab already did.
     *
     * A tab that has not caught up yet first follows the shared storage: when
     * the session it showed ended elsewhere, that is the whole sign-out. The
     * session live now belongs to another tab's sign-in, and revoking or
     * clearing it from here would sign that account out — before #524 it
     * also sent that account's refresh token to `logoutPath` next to the
     * ended account's bearer.
     *
     * @returns A promise settling with `onSessionEnd` and the revocation.
     */
    function logout(): Promise<void> {
        const followed = followSharedSession();
        if (!followed.continues) return followed.done;
        const revocation = revoke();
        const { done } = finish("logout");
        if (!revocation) return done;
        return Promise.all([revocation, done]).then(() => undefined);
    }

    /**
     * End the session after the client gave up on it and, when `redirectTo`
     * is set, leave the page once `onSessionEnd` settled.
     *
     * Separate from `logout` so an explicit sign-out stays a pure state change:
     * a caller that already navigates itself would otherwise get a second,
     * competing navigation. The hook is awaited before navigating because a
     * hard navigation aborts whatever request it still had in flight. Only the
     * call that ended a live session navigates; the rest of a burst of `401`s
     * waits on the same teardown, or returns at once inside a hook.
     */
    async function endSession(): Promise<void> {
        const { live, done } = finish("expired");
        await done.catch(() => undefined);
        if (live && redirectTo && typeof window !== "undefined") {
            window.location.assign(redirectTo);
        }
    }

    return {
        epoch: () => epoch,
        hooksRunning: () => hooksRunning,
        refresh: () => queue(),
        finish,
        followSharedSession,
        logout,
        endSession,
    };
}
