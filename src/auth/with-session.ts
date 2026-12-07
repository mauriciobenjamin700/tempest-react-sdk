import { SessionSupersededError } from "../http/errors";

/**
 * The session {@link withSession} binds an operation to — what
 * `createTempestAuth` returns satisfies it, so pass the preset as is.
 */
export interface SessionScope {
    /** The key of the session signed in now, or `null` when nobody is. */
    sessionKey: () => string | null;
}

/**
 * Whether the session `started` is no longer the one installed on `scope`.
 *
 * @param scope - The session source.
 * @param started - The key read when the operation started.
 * @returns `true` when the key changed; a throw reads as changed, so an
 * unreadable session fails closed.
 */
function superseded(scope: SessionScope, started: string): boolean {
    try {
        return scope.sessionKey() !== started;
    } catch {
        return true;
    }
}

/**
 * Bind an async operation to the session it starts in: the returned function
 * reads `scope.sessionKey()` when it is called and, if another session — or
 * nobody — is signed in by the time `fn` settles, rejects with
 * {@link SessionSupersededError} instead of handing over the outcome.
 *
 * Why it exists (#892): the browser has no async context, so a promise of the
 * app that starts in account A's session and resolves after `logout()` and
 * `login(B)` looks, to whoever consumes it, exactly like B's own data. Its
 * `.then(() => queryClient.setQueryData(...))` writes A's data on B's screen,
 * and `persistQueryClientOffline` stores it in B's snapshot — no reset of the
 * `QueryClient` reaches it, because the data arrives after the reset
 * (measured in `src/query/offline-persistence.signed-in-write.test.ts`).
 * `auth.api` already refuses a response of an ended session (#609); this does
 * the same for any promise, the app's own `fetch`, an IndexedDB read or a
 * third-party SDK included.
 *
 * The rules match `auth.api`'s:
 *
 * - **A token rotation is not a change.** The key is the session lineage, not
 *   the token, so a refresh in the middle keeps the outcome.
 * - **Nobody signed in at the start is not a session.** An operation started
 *   signed out carries no account's data, and its outcome is delivered even if
 *   someone signs in before it settles — the public catalog of the sign-in
 *   screen keeps working.
 * - **A rejection is superseded too.** A 403 of A's session is not B's to show;
 *   the original error is dropped. The rejection is an abort:
 *   `isAbortLikeError` recognises it, `describeApiError` returns `""` for it,
 *   and the SDK's error sinks (`ErrorState` with `error`, `AuthForm`,
 *   `useToast()`, `useErrorHandler`) render nothing (#895). As a `queryFn`,
 *   `shouldRetryQuery` replays it once, and the replay is bound to the session
 *   installed by then.
 *
 * What it cannot cover: data an app store still holds from A when a read
 * **starts** in B's session — that read belongs to B as far as anything can
 * tell. Clear such stores in `onSessionEnd`.
 *
 * @example
 * const auth = createTempestAuth<{ id: string }>({ baseURL: "https://api.example.com" });
 * const queryClient = new QueryClient();
 * const loadDraft = withSession(auth, async (id: string): Promise<string[]> => {
 *     const response = await fetch(`/drafts/${id}`);
 *     return (await response.json()) as string[];
 * });
 * loadDraft("42")
 *     .then((draft) => queryClient.setQueryData(["draft", "42"], draft))
 *     .catch((error: unknown) => {
 *         if (!isAbortLikeError(error)) throw error;
 *     });
 *
 * @param scope - The session source — the `createTempestAuth` preset.
 * @param fn - The operation. Its arguments pass through, so it can be a
 * `queryFn` or a `mutationFn` as is.
 * @returns `fn` bound to the session installed whenever it is called.
 */
export function withSession<TArgs extends unknown[], TResult>(
    scope: SessionScope,
    fn: (...args: TArgs) => TResult | PromiseLike<TResult>,
): (...args: TArgs) => Promise<Awaited<TResult>> {
    return async (...args: TArgs): Promise<Awaited<TResult>> => {
        const started = scope.sessionKey();
        let result: Awaited<TResult>;
        try {
            result = await fn(...args);
        } catch (error) {
            if (started !== null && superseded(scope, started)) throw new SessionSupersededError();
            throw error;
        }
        if (started !== null && superseded(scope, started)) throw new SessionSupersededError();
        return result;
    };
}
