import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { describeApiError, TempestApiError } from "../http";
import { sdkErrorText } from "../http/sdk-error";
import { createTempestAuth } from "./create-tempest-auth";
import type {
    CreateTempestAuthOptions,
    TempestAuth,
    TempestSessionEnd,
} from "./create-tempest-auth";

interface User {
    id: string;
}

type Auth = TempestAuth<User, { email: string; password: string }>;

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
 * Encode one JWT segment the way a backend would: base64url, no padding.
 *
 * @param value - The JSON value.
 * @returns The segment.
 */
function segment(value: unknown): string {
    return btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * An unsigned JWT naming `sub`, so a redemption can be told apart as another
 * account's (#579).
 *
 * @param sub - The subject.
 * @param n - A counter, so every token differs.
 * @returns The token.
 */
function jwt(sub: string, n: number): string {
    return `${segment({ alg: "HS256", typ: "JWT" })}.${segment({ sub, n })}.sig`;
}

/**
 * A body-mode backend whose login and refresh bodies the test sets.
 * `/api/auth/logout` records the refresh token it revokes; `/api/orders`
 * answers `401` to every bearer but the ones in `valid`, and records the
 * `Authorization` header of every request outside `/api/auth`.
 *
 * @returns The fetcher, the tunable bodies, the revoked tokens and the valid
 *   bearers and the headers sent.
 */
function tunableBackend(): {
    fetcher: typeof fetch;
    loginBody: { value: unknown };
    refreshBody: { value: unknown };
    revoked: string[];
    valid: Set<string>;
    sentWith: (string | undefined)[];
} {
    const loginBody: { value: unknown } = { value: null };
    const refreshBody: { value: unknown } = { value: null };
    const revoked: string[] = [];
    const valid = new Set<string>();
    const sentWith: (string | undefined)[] = [];
    const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const path = new URL(String(input)).pathname;
        if (path === "/api/auth/login") return jsonResponse(loginBody.value);
        if (path === "/api/auth/refresh") return jsonResponse(refreshBody.value);
        if (path === "/api/auth/logout") {
            const body = init?.body
                ? (JSON.parse(String(init.body)) as Record<string, string>)
                : {};
            revoked.push(body.refresh_token ?? "<cookie>");
            return new Response(null, { status: 204 });
        }
        const headers = (init?.headers ?? {}) as Record<string, string>;
        sentWith.push(headers.Authorization);
        const bearer = (headers.Authorization ?? "").replace("Bearer ", "");
        if (!valid.has(bearer)) return jsonResponse({ detail: "expired" }, 401);
        return jsonResponse({ ok: true });
    }) as typeof fetch;
    return { fetcher, loginBody, refreshBody, revoked, valid, sentWith };
}

const created: Auth[] = [];

/**
 * Open a body-mode preset with `logoutPath` over the backend.
 *
 * @param backend - The backend.
 * @param ended - Collects every `onSessionEnd` the preset runs.
 * @param extra - Extra options.
 * @returns The preset.
 */
function openAuth(
    backend: ReturnType<typeof tunableBackend>,
    ended: TempestSessionEnd<User>[] = [],
    extra: Partial<CreateTempestAuthOptions<User>> = {},
): Auth {
    const auth = createTempestAuth<User>({
        baseURL: "https://api.example.test",
        logoutPath: "/api/auth/logout",
        fetcher: backend.fetcher,
        onSessionEnd: (event) => {
            ended.push(event);
        },
        ...extra,
    });
    created.push(auth);
    return auth;
}

/**
 * A `parseUser` that refuses every payload, the way a consumer's schema
 * validation (`UserSchema.parse(data.user)`) does on a response it does not
 * recognize.
 *
 * @returns Never.
 * @throws {Error} Always.
 */
function rejectingParseUser(): User {
    throw new Error("user payload rejected");
}

/**
 * #914, first half: `replaceSession` installed the lineage, the access token
 * and the refresh token, and only then called `parseUser` — outside the `try`
 * whose `catch` undoes the sign-in. Measured on f0a1e5fc
 * (`npx vitest run src/auth/create-tempest-auth.malformed-response.test.ts`):
 * after a `parseUser` that throws, `login()` rejected with the token
 * `"tok-B"` still installed next to a `null` user and `"ref-B"` stored —
 * exactly the half-installed session #748 undoes when `mePath` fails. A
 * throwing `parseUser` now reaches the same undo: the refresh token is
 * revoked, the store cleared and `onSessionEnd` runs `"expired"`.
 */
describe("createTempestAuth — a parseUser that throws leaves no session (#914)", () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
    });

    afterEach(() => {
        for (const auth of created.splice(0)) auth.dispose();
    });

    it("undoes a login whose parseUser throws, revoking the refresh token it brought", async () => {
        const backend = tunableBackend();
        const ended: TempestSessionEnd<User>[] = [];
        const auth = openAuth(backend, ended, { parseUser: rejectingParseUser });
        backend.loginBody.value = { access_token: "tok-B", refresh_token: "ref-B" };

        const error = await auth
            .login({ email: "B", password: "x" })
            .catch((reason: unknown) => reason);

        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe("user payload rejected");
        expect(auth.useAuthStore.getState()).toMatchObject({ token: null, user: null });
        expect(auth.getToken()).toBeNull();
        expect(auth.sessionKey()).toBeNull();
        expect(localStorage.getItem("tempest-auth-refresh")).toBeNull();
        expect(backend.revoked).toEqual(["ref-B"]);
        expect(ended.map((event) => event.reason)).toEqual(["expired"]);
    });

    it("undoes a restore whose parseUser throws", async () => {
        const backend = tunableBackend();
        localStorage.setItem("tempest-auth-refresh", "ref-A");
        const auth = openAuth(backend, [], { parseUser: rejectingParseUser });
        backend.refreshBody.value = { access_token: "tok-A2", refresh_token: "ref-A2" };

        await expect(auth.restore()).rejects.toThrow("user payload rejected");

        expect(auth.getToken()).toBeNull();
        expect(auth.sessionKey()).toBeNull();
        expect(localStorage.getItem("tempest-auth-refresh")).toBeNull();
        expect(backend.revoked).toEqual(["ref-A2"]);
    });

    it("undoes an account switch a refresh brought when parseUser throws on it", async () => {
        const backend = tunableBackend();
        const ended: TempestSessionEnd<User>[] = [];
        let refuse = false;
        const auth = openAuth(backend, ended, {
            parseUser: (data) => {
                if (refuse) throw new Error("user payload rejected");
                return (data as { user: User }).user;
            },
        });
        backend.loginBody.value = {
            access_token: jwt("A", 1),
            refresh_token: "ref-A",
            user: { id: "A" },
        };
        await auth.login({ email: "A", password: "x" });
        refuse = true;
        backend.refreshBody.value = {
            access_token: jwt("B", 2),
            refresh_token: "ref-B",
            user: { id: "B" },
        };

        await expect(auth.refresh()).rejects.toThrow("user payload rejected");

        expect(auth.getToken()).toBeNull();
        expect(auth.useAuthStore.getState().user).toBeNull();
        expect(localStorage.getItem("tempest-auth-refresh")).toBeNull();
        expect(backend.revoked).toContain("ref-B");
        expect(ended.map((event) => event.reason)).toEqual(["switch", "expired"]);
    });

    it("keeps installing the embedded user when parseUser accepts the payload", async () => {
        const backend = tunableBackend();
        const auth = openAuth(backend, [], {
            parseUser: (data) => (data as { user: User }).user,
        });
        backend.loginBody.value = {
            access_token: "tok-B",
            refresh_token: "ref-B",
            user: { id: "B" },
        };

        await expect(auth.login({ email: "B", password: "x" })).resolves.toEqual({ id: "B" });

        expect(auth.useAuthStore.getState()).toMatchObject({ token: "tok-B", user: { id: "B" } });
    });
});

/**
 * #914, second half: `defaultParseTokens` cast the body without checking it.
 * Measured on f0a1e5fc with the same command: a `200` login without
 * `access_token` installed `undefined` as the token — `getToken()` answered
 * `undefined`, which every `getToken() !== null` check reads as signed in, so
 * `sessionKey()` minted a key for nobody; a `restore()` and a refresh did the
 * same. The tokens a credential request brings are now checked before
 * anything is installed, whichever `parseTokens` read them: a missing, empty
 * or non-string access token, or a refresh token that is neither a string nor
 * absent, rejects with a `TempestApiError` of code `INVALID_TOKEN_RESPONSE`.
 */
describe("createTempestAuth — a token response without a usable access token is refused (#914)", () => {
    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
    });

    afterEach(() => {
        for (const auth of created.splice(0)) auth.dispose();
    });

    it.each([
        ["no access_token", { refresh_token: "ref-B" }],
        ["an empty access_token", { access_token: "", refresh_token: "ref-B" }],
        ["a numeric access_token", { access_token: 42, refresh_token: "ref-B" }],
        ["a null body", null],
        ["a refresh_token that is an object", { access_token: "tok-B", refresh_token: {} }],
    ])("refuses a login answered with %s and installs nothing", async (_label, body) => {
        const backend = tunableBackend();
        const ended: TempestSessionEnd<User>[] = [];
        const auth = openAuth(backend, ended);
        backend.loginBody.value = body;

        const error = await auth
            .login({ email: "B", password: "x" })
            .catch((reason: unknown) => reason);

        expect(error).toBeInstanceOf(TempestApiError);
        expect(error).toMatchObject({ code: "INVALID_TOKEN_RESPONSE", status: 502 });
        expect(sdkErrorText(error)?.key).toBe("tempest.error.invalidTokenResponse");
        expect(describeApiError(error, "fallback")).toBe(
            "O servidor respondeu sem um token de acesso válido.",
        );
        expect(auth.getToken()).toBeNull();
        expect(auth.sessionKey()).toBeNull();
        expect(auth.isSessionKnown()).toBe(true);
        expect(localStorage.getItem("tempest-auth-refresh")).toBeNull();
        expect(ended).toEqual([]);
    });

    it("leaves the held session in place when a login is answered without access_token", async () => {
        const backend = tunableBackend();
        const auth = openAuth(backend);
        backend.loginBody.value = { access_token: "tok-A", refresh_token: "ref-A" };
        await auth.login({ email: "A", password: "x" });
        backend.loginBody.value = { refresh_token: "ref-B" };

        await expect(auth.login({ email: "B", password: "x" })).rejects.toMatchObject({
            code: "INVALID_TOKEN_RESPONSE",
        });

        expect(auth.getToken()).toBe("tok-A");
        expect(localStorage.getItem("tempest-auth-refresh")).toBe("ref-A");
    });

    it("refuses a restore answered without access_token", async () => {
        const backend = tunableBackend();
        localStorage.setItem("tempest-auth-refresh", "ref-A");
        const auth = openAuth(backend);
        backend.refreshBody.value = { refresh_token: "ref-A2" };

        await expect(auth.restore()).rejects.toMatchObject({ code: "INVALID_TOKEN_RESPONSE" });

        expect(auth.getToken()).toBeNull();
        expect(auth.sessionKey()).toBeNull();
    });

    it("refuses a boot refresh answered without access_token", async () => {
        const backend = tunableBackend();
        localStorage.setItem("tempest-auth-refresh", "ref-A");
        const auth = openAuth(backend);
        backend.refreshBody.value = {};

        await expect(auth.refresh()).rejects.toMatchObject({ code: "INVALID_TOKEN_RESPONSE" });

        expect(auth.getToken()).toBeNull();
        expect(auth.sessionKey()).toBeNull();
    });

    it("never replays a request with an undefined bearer after a refresh without access_token", async () => {
        const backend = tunableBackend();
        const auth = openAuth(backend);
        backend.loginBody.value = { access_token: "tok-A", refresh_token: "ref-A" };
        await auth.login({ email: "A", password: "x" });
        backend.refreshBody.value = { refresh_token: "ref-A2" };

        await expect(auth.api.get("/api/orders")).rejects.toBeInstanceOf(Error);

        expect(backend.sentWith).toEqual(["Bearer tok-A"]);
        expect(auth.getToken()).not.toBeUndefined();
    });

    it("checks the tokens a custom parseTokens returns too", async () => {
        const backend = tunableBackend();
        const auth = openAuth(backend, [], {
            parseTokens: (data) => ({ token: (data as { jwt: string }).jwt }),
        });
        backend.loginBody.value = { token: "tok-B" };

        await expect(auth.login({ email: "B", password: "x" })).rejects.toMatchObject({
            code: "INVALID_TOKEN_RESPONSE",
        });

        expect(auth.getToken()).toBeNull();
    });

    it("treats a null refresh_token as absent, the shape of a cookie-mode response", async () => {
        const backend = tunableBackend();
        const auth = openAuth(backend);
        backend.loginBody.value = { access_token: "tok-B", refresh_token: null };

        await auth.login({ email: "B", password: "x" });

        expect(auth.getToken()).toBe("tok-B");
        expect(localStorage.getItem("tempest-auth-refresh")).toBeNull();
    });
});
