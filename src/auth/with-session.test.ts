import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { SessionSupersededError } from "../http/errors";
import { createTempestAuth } from "./create-tempest-auth";
import type { TempestAuth } from "./create-tempest-auth";
import { withSession } from "./with-session";
import type { SessionScope } from "./with-session";

interface User {
    id: string;
}

type Auth = TempestAuth<User, { email: string; password: string }>;

/**
 * A session source whose key the test moves by hand.
 *
 * @param initial - The key at the start.
 * @returns The scope and the setter.
 */
function manualScope(initial: string | null): {
    scope: SessionScope;
    set: (key: string | null) => void;
} {
    let key = initial;
    return {
        scope: { sessionKey: () => key },
        set: (next) => {
            key = next;
        },
    };
}

/**
 * A promise the test settles from outside.
 *
 * @returns The promise with its resolve and reject.
 */
function deferred<T>(): {
    promise: Promise<T>;
    resolve: (value: T) => void;
    reject: (error: unknown) => void;
} {
    let resolve!: (value: T) => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

describe("withSession", () => {
    it("delivers the outcome when the session that started it is still installed", async () => {
        const { scope } = manualScope("A");
        const load = withSession(scope, (id: string) => Promise.resolve(`data-${id}`));

        await expect(load("1")).resolves.toBe("data-1");
    });

    it("rejects with SessionSupersededError when another session is installed by the time it resolves", async () => {
        const { scope, set } = manualScope("A");
        const gate = deferred<string>();
        const pending = withSession(scope, () => gate.promise)();
        set("B");
        gate.resolve("private-of-A");

        await expect(pending).rejects.toBeInstanceOf(SessionSupersededError);
    });

    it("rejects with SessionSupersededError when nobody is signed in by the time it resolves", async () => {
        const { scope, set } = manualScope("A");
        const gate = deferred<string>();
        const pending = withSession(scope, () => gate.promise)();
        set(null);
        gate.resolve("private-of-A");

        await expect(pending).rejects.toBeInstanceOf(SessionSupersededError);
    });

    it("replaces the error of an ended session instead of handing it to the next one", async () => {
        const { scope, set } = manualScope("A");
        const gate = deferred<string>();
        const pending = withSession(scope, () => gate.promise)();
        set("B");
        gate.reject(new Error("403 of A"));

        await expect(pending).rejects.toBeInstanceOf(SessionSupersededError);
    });

    it("keeps the error of a session that is still installed", async () => {
        const { scope } = manualScope("A");
        const failure = new Error("403 of A");

        await expect(withSession(scope, () => Promise.reject(failure))()).rejects.toBe(failure);
    });

    it("delivers an outcome started signed out even if someone signs in before it settles", async () => {
        const { scope, set } = manualScope(null);
        const gate = deferred<string[]>();
        const pending = withSession(scope, () => gate.promise)();
        set("B");
        gate.resolve(["public-catalog"]);

        await expect(pending).resolves.toEqual(["public-catalog"]);
    });

    it("fails closed when the session cannot be read at the end", async () => {
        let reads = 0;
        const scope: SessionScope = {
            sessionKey: () => {
                reads += 1;
                if (reads > 1) throw new Error("storage gone");
                return "A";
            },
        };

        await expect(withSession(scope, () => "value")()).rejects.toBeInstanceOf(
            SessionSupersededError,
        );
    });

    it("reads the session on each call, not when it is bound", async () => {
        const { scope, set } = manualScope("A");
        const load = withSession(scope, () => Promise.resolve("value"));
        set("B");

        await expect(load()).resolves.toBe("value");
    });

    it("accepts a synchronous function", async () => {
        const { scope } = manualScope("A");

        await expect(withSession(scope, (n: number) => n * 2)(21)).resolves.toBe(42);
    });
});

describe("withSession — bound to createTempestAuth", () => {
    const created: Auth[] = [];
    let account = "A";

    /**
     * A preset over a backend that signs in whichever account `account` names.
     *
     * @returns The preset.
     */
    function preset(): Auth {
        let issued = 0;
        const fetcher = (async (input: RequestInfo | URL) => {
            const path = new URL(String(input)).pathname;
            if (path === "/api/auth/login") {
                issued += 1;
                return new Response(JSON.stringify({ access_token: `${account}-tok-${issued}` }), {
                    status: 200,
                    headers: { "content-type": "application/json" },
                });
            }
            if (path === "/api/auth/me") {
                return new Response(JSON.stringify({ id: account }), {
                    status: 200,
                    headers: { "content-type": "application/json" },
                });
            }
            return new Response(null, { status: 204 });
        }) as typeof fetch;
        const auth = createTempestAuth<User>({
            baseURL: "https://api.example.test",
            mePath: "/api/auth/me",
            fetcher,
        });
        created.push(auth);
        return auth;
    }

    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        account = "A";
    });

    afterEach(() => {
        for (const auth of created.splice(0)) auth.dispose();
    });

    it("refuses what an operation started in A brings back after logout() and login(B)", async () => {
        const auth = preset();
        await auth.login({ email: "a", password: "x" });
        const gate = deferred<string[]>();
        const pending = withSession(auth, () => gate.promise)();
        await auth.logout();
        account = "B";
        await auth.login({ email: "b", password: "x" });
        gate.resolve(["private-of-A"]);

        await expect(pending).rejects.toBeInstanceOf(SessionSupersededError);
    });

    it("refuses it when A signs in again, because the new login is another session", async () => {
        const auth = preset();
        await auth.login({ email: "a", password: "x" });
        const gate = deferred<string>();
        const pending = withSession(auth, () => gate.promise)();
        await auth.login({ email: "a", password: "x" });
        gate.resolve("value");

        await expect(pending).rejects.toBeInstanceOf(SessionSupersededError);
    });

    it("keeps the outcome across a token rotation of the same session", async () => {
        const auth = preset();
        await auth.login({ email: "a", password: "x" });
        const gate = deferred<string>();
        const pending = withSession(auth, () => gate.promise)();
        auth.useAuthStore.getState().setToken("A-rotated");
        gate.resolve("value");

        await expect(pending).resolves.toBe("value");
    });
});
