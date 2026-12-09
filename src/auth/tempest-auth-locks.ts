import { REFRESH_LOCK_WAIT_MS } from "./tempest-auth-support";

/** The two origin-wide Web Locks a `createTempestAuth` preset takes. */
export interface AuthLocks {
    /** Run a redemption under the refresh lock, see `createAuthLocks`. */
    underRefreshLock: <T>(run: () => Promise<T>, waitMs?: number) => Promise<T>;
    /** Take the sign-in lock without waiting, see `createAuthLocks`. */
    claimSignIn: () => Promise<(() => void) | null>;
    /** Wait until no sign-in holds the sign-in lock, see `createAuthLocks`. */
    awaitSignIn: () => Promise<void>;
}

/**
 * Bind the refresh lock and the sign-in lock of one `createTempestAuth`
 * preset, named after its persist key so two presets of one origin never
 * contend.
 *
 * A redemption that finds the sign-in lock held answers
 * {@link SIGN_IN_PENDING}; that decision belongs to the caller, which is why
 * only the locking itself lives here.
 *
 * @param storeName - The preset's persist key.
 * @param storage - Only `"local"` shares a session between tabs and takes
 *   the locks; `"session"` runs every redemption unlocked.
 * @returns The bound locks.
 */
export function createAuthLocks(storeName: string, storage: "local" | "session"): AuthLocks {
    const refreshLockName = `tempest-react-sdk:${storeName}:refresh`;
    const signInLockName = `tempest-react-sdk:${storeName}:sign-in`;

    /**
     * Run `run` while holding the origin-wide refresh lock, when there is one
     * to hold (run-7 hardening note).
     *
     * Two tabs whose requests expire together used to redeem the same refresh
     * token at once. A backend with reuse detection — the tempest-fastapi-sdk
     * has it — answers the second redemption by revoking the whole rotation
     * family, so the session ends in every tab. The common trigger is a
     * browser restart that restores several tabs, each calling the boot
     * `refresh()`: measured with two presets over a reuse-detecting backend,
     * both presented `ref-1`, the family was revoked, and no refresh token was
     * left alive.
     *
     * The lock is the Web Locks API (`navigator.locks`), held only for the
     * redemption round trip. Only `storage: "local"` shares a session between
     * tabs, so `"session"` takes no lock. Fail-open, by design: without the
     * API (SSR, an old browser, jsdom), when acquiring it throws (an opaque
     * origin), or after {@link REFRESH_LOCK_WAIT_MS} of waiting behind a tab
     * that never releases it, the redemption runs unlocked — the behaviour
     * before the lock existed — instead of leaving the request hanging.
     *
     * A cookie-mode `logoutPath` revocation runs under the same lock, with
     * its own bound, see `createRevocation`'s `revoke()` (#913).
     *
     * @param run - The redemption, or the revocation.
     * @param waitMs - How long to wait for the lock before running unlocked.
     * @returns A promise settling with `run`.
     */
    async function underRefreshLock<T>(
        run: () => Promise<T>,
        waitMs: number = REFRESH_LOCK_WAIT_MS,
    ): Promise<T> {
        const locks = lockManager();
        if (!locks) return run();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), waitMs);
        let acquired = false;
        let result!: T;
        try {
            await locks.request(refreshLockName, { signal: controller.signal }, async () => {
                acquired = true;
                clearTimeout(timer);
                result = await run();
            });
        } catch (error) {
            if (acquired) throw error;
            clearTimeout(timer);
            return run();
        }
        return result;
    }

    /**
     * The origin's Web Locks manager, when the session is shared by every tab
     * (`storage: "local"`) and the browser has one.
     *
     * @returns The manager, or undefined.
     */
    function lockManager(): LockManager | undefined {
        return storage === "local" && typeof navigator !== "undefined"
            ? (navigator as Partial<Navigator>).locks
            : undefined;
    }

    /**
     * Take the origin-wide **sign-in lock** without waiting, from inside the
     * refresh lock and before a redemption (#594).
     *
     * The refresh lock covers the redemption round trip only. A redemption
     * installed as a sign-in — `restore()`, or a refresh that redeemed another
     * account — is installed after that lock is released, once `onSessionEnd`
     * settled and the user loaded, and until then the storage still holds the
     * refresh token it spent (or none: the teardown cleared it). A tab that
     * took the refresh lock in that window redeemed that token again — a
     * backend with reuse detection answers by revoking the whole family — or
     * presented none and failed. So such a redemption holds this second lock
     * from before its request until the sign-in is installed, and a
     * redemption that finds it held answers {@link SIGN_IN_PENDING} instead of
     * presenting the stored token.
     *
     * A second lock, not a longer hold of the refresh lock, so the hook and
     * the user load keep running outside the window in which every other tab
     * waits to redeem: only a tab that would have presented the spent token
     * waits on them. Fail-open like the refresh lock: without the API, or
     * when the request throws, every claim succeeds.
     *
     * @returns The release of the claim, or null when another sign-in holds
     *   the lock.
     */
    async function claimSignIn(): Promise<(() => void) | null> {
        const locks = lockManager();
        if (!locks) return () => undefined;
        let release!: () => void;
        const held = new Promise<void>((resolve) => {
            release = resolve;
        });
        try {
            return await new Promise<(() => void) | null>((resolve, reject) => {
                locks
                    .request(signInLockName, { ifAvailable: true }, (lock) => {
                        if (lock === null) {
                            resolve(null);
                            return undefined;
                        }
                        resolve(release);
                        return held;
                    })
                    .catch(reject);
            });
        } catch {
            return () => undefined;
        }
    }

    /**
     * Wait — at most {@link REFRESH_LOCK_WAIT_MS} — until no sign-in holds the
     * sign-in lock, see `claimSignIn`. Never rejects.
     */
    async function awaitSignIn(): Promise<void> {
        const locks = lockManager();
        if (!locks) return;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REFRESH_LOCK_WAIT_MS);
        await locks
            .request(signInLockName, { signal: controller.signal }, () => undefined)
            .catch(() => undefined);
        clearTimeout(timer);
    }

    return { underRefreshLock, claimSignIn, awaitSignIn };
}
