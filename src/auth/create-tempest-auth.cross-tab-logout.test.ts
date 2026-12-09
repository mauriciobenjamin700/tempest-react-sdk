import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createTempestAuth } from "./create-tempest-auth";
import type { TempestAuth } from "./create-tempest-auth";
import { LOGOUT_REVOCATION_WAIT_MS } from "./tempest-auth-support";

interface User {
    id: string;
}

type Auth = TempestAuth<User, { email: string; password: string }>;

/** How the backend's `logoutPath` treats the cookie it is presented. */
type RevokeMode = "presented-only" | "family";

/**
 * Build a JSON `Response`, since the client only parses a body when the content
 * type says JSON.
 *
 * @param body - Value to serialize.
 * @param status - HTTP status, defaulting to 200.
 * @returns The response.
 */
function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
    });
}

/**
 * A cookie-refresh backend with one shared cookie jar, the way every tab of
 * an origin shares the browser's: `/login` and `/refresh` set the cookie,
 * `/logout` revokes the cookie it is presented — only that one
 * (`"presented-only"`), or its whole rotation family (`"family"`) — and
 * clears the jar.
 *
 * `hold()` makes the next refresh rotate on the server and then wait for
 * `release()` before its response sets the rotated cookie: the window in
 * which another tab's `logout()` used to present the pre-rotation cookie.
 *
 * @param mode - What `/logout` revokes.
 * @returns The fetcher factory, the request log and the jar's state.
 */
function sharedJarBackend(mode: RevokeMode) {
    let jar: string | null = null;
    const live = new Map<string, string>();
    const familyOf = new Map<string, string>();
    const access = new Map<string, string>();
    const log: string[] = [];
    let minted = 0;
    let gated = false;
    let open!: () => void;
    const gate = new Promise<void>((resolve) => {
        open = resolve;
    });

    /**
     * Issue a new access token and refresh cookie for `account`.
     *
     * @param account - The account the pair belongs to.
     * @param family - The rotation family of the refresh cookie.
     * @returns The pair.
     */
    function mint(account: string, family: string): { token: string; cookie: string } {
        minted += 1;
        const token = `${account}-tok-${minted}`;
        const cookie = `${account}-ref-${minted}`;
        access.set(token, account);
        live.set(cookie, account);
        familyOf.set(cookie, family);
        return { token, cookie };
    }

    /**
     * The fetcher one tab goes through.
     *
     * @param tab - Name logged next to every request.
     * @returns The fetcher.
     */
    function fetcher(tab: string): typeof fetch {
        return (async (input: RequestInfo | URL, init?: RequestInit) => {
            const url = String(input);
            const headers = (init?.headers ?? {}) as Record<string, string>;
            const bearer = (headers.Authorization ?? "").replace("Bearer ", "");
            const cookie = jar;
            if (url.endsWith("/login")) {
                const { token, cookie: set } = mint("A", `family-${minted + 1}`);
                jar = set;
                return jsonResponse({ access_token: token, user: { id: "A" } });
            }
            if (url.endsWith("/refresh")) {
                log.push(`${tab} refresh cookie=${cookie}`);
                const owner = cookie ? live.get(cookie) : undefined;
                if (!cookie || !owner) return jsonResponse({ detail: "revoked" }, 401);
                live.delete(cookie);
                const { token, cookie: set } = mint(owner, familyOf.get(cookie) as string);
                if (gated) await gate;
                jar = set;
                return jsonResponse({ access_token: token });
            }
            if (url.endsWith("/logout")) {
                log.push(`${tab} logout cookie=${cookie}`);
                if (cookie) {
                    if (mode === "family") {
                        const family = familyOf.get(cookie);
                        for (const [each, of] of familyOf) if (of === family) live.delete(each);
                    } else {
                        live.delete(cookie);
                    }
                }
                access.delete(bearer);
                jar = null;
                return new Response(null, { status: 204 });
            }
            const owner = access.get(bearer);
            return owner ? jsonResponse({ as: owner }) : jsonResponse({ detail: "expired" }, 401);
        }) as typeof fetch;
    }

    return {
        fetcher,
        log,
        hold: (): void => {
            gated = true;
        },
        release: (): void => open(),
        expire: (token: string): boolean => access.delete(token),
        jar: (): string | null => jar,
        refreshable: (cookie: string | null): boolean => (cookie ? live.has(cookie) : false),
        logouts: (): number => log.filter((line) => line.includes(" logout ")).length,
    };
}

/**
 * An in-memory `LockManager` shared by every "tab": exclusive locks granted in
 * request order, passing a lock object to the callback and honouring
 * `ifAvailable` and `signal`, as the Web Locks API does.
 *
 * @returns The manager.
 */
function fakeLocks(): {
    request: (
        name: string,
        options: { signal?: AbortSignal; ifAvailable?: boolean },
        callback: (lock: { name: string } | null) => unknown,
    ) => Promise<unknown>;
} {
    const tails = new Map<string, Promise<void>>();
    const pending = new Map<string, number>();
    return {
        async request(name, options, callback) {
            if (options.ifAvailable && (pending.get(name) ?? 0) > 0) return await callback(null);
            pending.set(name, (pending.get(name) ?? 0) + 1);
            const previous = tails.get(name) ?? Promise.resolve();
            let release!: () => void;
            const mine = new Promise<void>((resolve) => {
                release = resolve;
            });
            tails.set(
                name,
                previous.then(() => mine),
            );
            const done = (): void => {
                pending.set(name, (pending.get(name) ?? 1) - 1);
                release();
            };
            try {
                await new Promise<void>((resolve, reject) => {
                    options.signal?.addEventListener("abort", () =>
                        reject(new DOMException("aborted", "AbortError")),
                    );
                    void previous.then(resolve);
                });
            } catch (error) {
                done();
                throw error;
            }
            try {
                return await callback({ name });
            } finally {
                done();
            }
        },
    };
}

const created: Auth[] = [];

/**
 * Open one "tab" in cookie mode with `logoutPath`, over the shared storage.
 *
 * @param name - Name its requests are logged under.
 * @param backend - The shared backend.
 * @param onSessionEnd - Optional session-end hook.
 * @returns The tab's preset.
 */
function openTab(
    name: string,
    backend: ReturnType<typeof sharedJarBackend>,
    onSessionEnd?: Parameters<typeof createTempestAuth<User>>[0]["onSessionEnd"],
): Auth {
    const auth = createTempestAuth<User>({
        baseURL: "https://api.example.test",
        fetcher: backend.fetcher(name),
        withCredentials: true,
        logoutPath: "/api/auth/logout",
        parseUser: (data) => (data as { user?: User }).user ?? null,
        onSessionEnd,
    });
    created.push(auth);
    return auth;
}

/**
 * Let pending promises and zero-delay timers run.
 *
 * @param turns - How many macrotask turns to yield.
 */
async function settle(turns = 5): Promise<void> {
    for (let i = 0; i < turns; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Sign tab A in, open tab B on the same session, start a refresh in A that
 * the server rotates but holds before it answers, then `logout()` from
 * `logoutFrom` and let the refresh answer.
 *
 * @param mode - What the backend's `/logout` revokes.
 * @param logoutFrom - The tab that signs out.
 * @returns What survived, and what a fresh page's boot `refresh()` got.
 */
async function logoutDuringRefresh(
    mode: RevokeMode,
    logoutFrom: "other" | "same",
): Promise<{
    jar: string | null;
    refreshable: boolean;
    boot: PromiseSettledResult<unknown>;
    bootToken: string | null;
    logoutsBeforeResponse: number;
}> {
    const backend = sharedJarBackend(mode);
    const tabA = openTab("A", backend);
    await tabA.login({ email: "a@example.test", password: "x" });
    const tabB = openTab("B", backend);
    backend.expire("A-tok-1");
    backend.hold();
    const pending = tabA.api.get("/api/orders").catch(() => undefined);
    await settle();
    const signingOut = (logoutFrom === "other" ? tabB : tabA).logout();
    await settle();
    const logoutsBeforeResponse = backend.logouts();
    backend.release();
    await signingOut;
    await pending;
    await settle();
    const jar = backend.jar();
    const refreshable = backend.refreshable(jar);
    const next = openTab("next", backend);
    const [boot] = await Promise.allSettled([next.refresh()]);
    return { jar, refreshable, boot, bootToken: next.getToken(), logoutsBeforeResponse };
}

/**
 * #913 (security audit run-21, lead `needs_validation`): in cookie mode,
 * `logout()` waited only for its own preset's login and refresh requests. A
 * refresh another tab had on the wire was not waited for, so the revocation
 * carried the pre-rotation cookie, that tab's response then set the rotated
 * one, the tab discarded it as superseded — and in cookie mode a discarded
 * redemption is not revoked. Against a backend that revokes only the cookie it
 * is presented, the rotated cookie survived and a fresh page's boot
 * `refresh()` signed the previous account back in. Measured before the fix
 * with `npx vitest run src/auth/create-tempest-auth.cross-tab-logout.test.ts`:
 * the revocation left before the refresh answered, the jar held `A-ref-2`,
 * still refreshable, and the boot `refresh()` resolved with `A-tok-3`.
 */
describe("createTempestAuth — a cookie logout waits for another tab's refresh (#913)", () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        Object.defineProperty(navigator, "locks", { configurable: true, value: fakeLocks() });
    });

    afterEach(() => {
        vi.useRealTimers();
        for (const auth of created.splice(0)) auth.dispose();
        Reflect.deleteProperty(navigator, "locks");
    });

    it("leaves no refreshable cookie when another tab signs out during a refresh", async () => {
        const result = await logoutDuringRefresh("presented-only", "other");

        expect(result.logoutsBeforeResponse).toBe(0);
        expect(result.refreshable).toBe(false);
        expect(result.boot.status).toBe("rejected");
        expect(result.bootToken).toBeNull();
    });

    it("leaves no refreshable cookie against a backend that revokes the whole family", async () => {
        const result = await logoutDuringRefresh("family", "other");

        expect(result.refreshable).toBe(false);
        expect(result.boot.status).toBe("rejected");
    });

    it("leaves no refreshable cookie when the refreshing tab itself signs out", async () => {
        const result = await logoutDuringRefresh("presented-only", "same");

        expect(result.logoutsBeforeResponse).toBe(0);
        expect(result.refreshable).toBe(false);
        expect(result.boot.status).toBe("rejected");
    });

    it("sends the revocation after LOGOUT_REVOCATION_WAIT_MS when the refresh lock is never released", async () => {
        const backend = sharedJarBackend("presented-only");
        const tabA = openTab("A", backend);
        await tabA.login({ email: "a@example.test", password: "x" });
        const tabB = openTab("B", backend);
        const locks = (navigator as unknown as { locks: ReturnType<typeof fakeLocks> }).locks;
        void locks.request(
            "tempest-react-sdk:tempest-auth:refresh",
            {},
            () => new Promise<never>(() => undefined),
        );
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

        const signingOut = tabB.logout();
        await vi.advanceTimersByTimeAsync(LOGOUT_REVOCATION_WAIT_MS - 1);
        expect(backend.logouts()).toBe(0);
        await vi.advanceTimersByTimeAsync(1);
        await signingOut;

        expect(backend.logouts()).toBe(1);
        expect(backend.refreshable(backend.jar())).toBe(false);
    });

    it("does not deadlock when onSessionEnd signs out during a restore that holds the sign-in lock", async () => {
        const backend = sharedJarBackend("presented-only");
        let signedOut: Promise<void> | null = null;
        const tab: Auth = openTab("A", backend, async (event) => {
            if (event.reason !== "switch") return;
            signedOut = tab.logout();
            await signedOut;
        });
        await tab.login({ email: "a@example.test", password: "x" });
        const startedAt = Date.now();

        await Promise.allSettled([tab.restore()]);

        expect(signedOut).not.toBeNull();
        expect(Date.now() - startedAt).toBeLessThan(1_000);
        expect(backend.logouts()).toBe(1);
    });
});
