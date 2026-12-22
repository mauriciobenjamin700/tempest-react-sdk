/**
 * `scripts/background-server.mjs`, the server `docs:shots` starts. Before
 * #816 it killed `npm` and left the `vite` it had spawned holding port 4173,
 * which then made the next `make check` time out in Playwright's web server.
 *
 * @vitest-environment node
 */

import { spawn } from "node:child_process";
import { connect, createServer } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { startBackgroundServer } from "../scripts/background-server.mjs";

/**
 * Lowest and highest port `freePort` draws from: below the kernel's ephemeral
 * range (32768 and up by default on Linux; 44620–48715 on the WSL machine
 * where #951 showed up), so no `listen(0)` and no outgoing connection elsewhere
 * on the machine is handed the same number between the draw and the spawn.
 */
const PORT_RANGE = { low: 20_000, high: 32_000 } as const;

/**
 * Per-test timeout: each test spawns node processes and waits on HTTP, and on
 * a loaded machine one spawn took longer than the default 5 s (#951).
 */
const SPAWN_TEST_TIMEOUT_MS = 30_000;

/**
 * A port nothing listens on, outside the ephemeral range.
 *
 * Asking the kernel with `listen(0)` and closing returns a port that the next
 * `listen(0)` anywhere on the machine may get before the test binds it; under a
 * loaded `make check` another process answered on it with an empty body (#951).
 *
 * @returns The port.
 */
async function freePort(): Promise<number> {
    for (let attempt = 0; attempt < 50; attempt += 1) {
        const port =
            PORT_RANGE.low + Math.floor(Math.random() * (PORT_RANGE.high - PORT_RANGE.low));
        const server = createServer();
        const bound = await new Promise<boolean>((resolve) => {
            server.once("error", () => resolve(false));
            server.listen(port, "127.0.0.1", () => resolve(true));
        });
        if (bound) {
            await new Promise((resolve) => server.close(resolve));
            return port;
        }
    }
    throw new Error("no free port in the range");
}

/**
 * A parent that only spawns a child, and a child that holds the port — the
 * shape of `npm run preview` starting `vite preview`.
 *
 * @param port Port the grandchild listens on.
 * @param body What the grandchild answers, so a test can tell its server from
 *   anything else on the port.
 * @returns `node -e` arguments.
 */
function parentSpawningServer(port: number, body: string): string[] {
    const server = `require("http").createServer((q, r) => r.end(${JSON.stringify(body)})).listen(${port}, "127.0.0.1")`;
    const parent = `const c = require("child_process").spawn(process.execPath, ["-e", ${JSON.stringify(server)}], { stdio: "ignore" }); setInterval(() => {}, 1000);`;
    return ["-e", parent];
}

/**
 * Whether the port still answers after a short wait.
 *
 * @param origin The origin.
 * @returns `true` when it answers.
 */
async function stillAnswers(origin: string): Promise<boolean> {
    for (let attempt = 0; attempt < 20; attempt += 1) {
        try {
            await fetch(origin, { signal: AbortSignal.timeout(300) });
        } catch {
            return false;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return true;
}

/**
 * Whether `origin` holds an open TCP port, without sending a request the
 * leftover server would answer slowly.
 *
 * @param origin The origin.
 * @returns `true` once a connection is accepted.
 */
async function answersOnce(origin: string): Promise<boolean> {
    const { port } = new URL(origin);
    return new Promise((resolve) => {
        const socket = connect(Number(port), "127.0.0.1");
        socket.once("connect", () => {
            socket.destroy();
            resolve(true);
        });
        socket.once("error", () => resolve(false));
    });
}

const stops: (() => void)[] = [];

afterEach(() => {
    for (const stop of stops.splice(0)) stop();
});

describe("startBackgroundServer", { timeout: SPAWN_TEST_TIMEOUT_MS }, () => {
    it("stops the grandchild that holds the port, not only the process it started", async () => {
        const port = await freePort();
        const origin = `http://127.0.0.1:${port}`;
        const stop = await startBackgroundServer({
            command: process.execPath,
            args: parentSpawningServer(port, "grandchild"),
            origin,
        });
        expect(await (await fetch(origin)).text()).toBe("grandchild");
        stop();
        expect(await stillAnswers(origin)).toBe(false);
    });

    it("refuses a port that already answers instead of capturing a stale server", async () => {
        const port = await freePort();
        const origin = `http://127.0.0.1:${port}`;
        stops.push(
            await startBackgroundServer({
                command: process.execPath,
                args: parentSpawningServer(port, "first"),
                origin,
            }),
        );
        await expect(
            startBackgroundServer({
                command: process.execPath,
                args: parentSpawningServer(port, "second"),
                origin,
            }),
        ).rejects.toThrow(/already in use/);
    });

    it("refuses a leftover server that is too slow to answer the probe (#951)", async () => {
        const port = await freePort();
        const origin = `http://127.0.0.1:${port}`;
        const slowOnce = `let n = 0; require("http").createServer((q, r) => { if (n++ === 0) { const t = Date.now(); while (Date.now() - t < 1500); } r.end("leftover"); }).listen(${port}, "127.0.0.1")`;
        const leftover = spawn(process.execPath, ["-e", slowOnce], { stdio: "ignore" });
        stops.push(() => leftover.kill());
        while (!(await answersOnce(origin))) {
            await new Promise((resolve) => setTimeout(resolve, 100));
        }
        await expect(
            startBackgroundServer({
                command: process.execPath,
                args: parentSpawningServer(port, "fresh"),
                origin,
            }),
        ).rejects.toThrow(/already in use/);
    });

    it("gives up when the process exits without ever answering", async () => {
        const port = await freePort();
        await expect(
            startBackgroundServer({
                command: process.execPath,
                args: ["-e", "process.exit(1)"],
                origin: `http://127.0.0.1:${port}`,
                timeoutMs: 5000,
            }),
        ).rejects.toThrow(/did not answer/);
    });
});
