import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerServiceWorker } from "./register-service-worker";

type Listener = () => void;

interface FakeWorker {
    state: ServiceWorkerState;
    postMessage: ReturnType<typeof vi.fn>;
    addEventListener: (name: string, listener: Listener) => void;
    fire: (name: string) => void;
}

function fakeWorker(state: ServiceWorkerState): FakeWorker {
    const listeners: Record<string, Listener[]> = {};
    return {
        state,
        postMessage: vi.fn(),
        addEventListener: (name, listener) => {
            (listeners[name] ??= []).push(listener);
        },
        fire: (name) => listeners[name]?.forEach((listener) => listener()),
    };
}

interface FakeRegistration {
    active: object;
    installing: FakeWorker | null;
    waiting: FakeWorker | null;
    update: ReturnType<typeof vi.fn>;
    addEventListener: (name: string, listener: Listener) => void;
}

function stubRegistration(registration: FakeRegistration): void {
    Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value: {
            register: vi.fn().mockResolvedValue(registration),
            controller: {},
            getRegistrations: vi.fn().mockResolvedValue([]),
            addEventListener: vi.fn(),
        },
    });
}

function registrationWith(
    installing: FakeWorker | null,
    waiting: FakeWorker | null,
): FakeRegistration {
    return {
        active: {},
        installing,
        waiting,
        update: vi.fn().mockResolvedValue(undefined),
        addEventListener: vi.fn(),
    };
}

describe("registerServiceWorker — workers whose updatefound this page never saw (#861)", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("announces a worker still installing when register() resolves, once it is installed", async () => {
        const onUpdate = vi.fn();
        const installing = fakeWorker("installing");
        const registration = registrationWith(installing, null);
        stubRegistration(registration);

        await registerServiceWorker({ url: "/sw.js", onUpdate });
        expect(onUpdate).not.toHaveBeenCalled();

        installing.state = "installed";
        installing.fire("statechange");
        installing.fire("statechange");

        expect(onUpdate).toHaveBeenCalledTimes(1);
        expect(onUpdate).toHaveBeenCalledWith(installing, registration);
    });

    it("announces a worker that reached waiting unseen on the next autoUpdate poll", async () => {
        const onUpdate = vi.fn();
        const registration = registrationWith(null, null);
        stubRegistration(registration);

        await registerServiceWorker({
            url: "/sw.js",
            onUpdate,
            autoUpdate: true,
            updateIntervalMs: 1000,
            reloadOnActivate: false,
        });
        const arrived = fakeWorker("installed");
        registration.waiting = arrived;
        expect(onUpdate).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(1000);
        await vi.advanceTimersByTimeAsync(1000);

        expect(registration.update).toHaveBeenCalledTimes(2);
        expect(onUpdate).toHaveBeenCalledTimes(1);
        expect(onUpdate).toHaveBeenCalledWith(arrived, registration);
    });

    it("still reads waiting after a poll whose update() rejected", async () => {
        const onUpdate = vi.fn();
        const registration = registrationWith(null, null);
        registration.update.mockRejectedValue(new Error("offline"));
        stubRegistration(registration);

        await registerServiceWorker({
            url: "/sw.js",
            onUpdate,
            autoUpdate: true,
            updateIntervalMs: 1000,
            reloadOnActivate: false,
        });
        registration.waiting = fakeWorker("installed");
        await vi.advanceTimersByTimeAsync(1000);

        expect(onUpdate).toHaveBeenCalledTimes(1);
    });
});

describe("registerServiceWorker — activateWaiting", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("tells a waiting worker to activate when activateWaiting says yes, once", async () => {
        const waiting = fakeWorker("installed");
        const registration = registrationWith(null, waiting);
        stubRegistration(registration);
        const activateWaiting = vi.fn().mockResolvedValue(true);

        await registerServiceWorker({
            url: "/sw.js",
            autoUpdate: true,
            updateIntervalMs: 1000,
            reloadOnActivate: false,
            activateWaiting,
        });
        await vi.advanceTimersByTimeAsync(1000);
        document.dispatchEvent(new Event("visibilitychange"));
        await vi.advanceTimersByTimeAsync(0);

        expect(activateWaiting).toHaveBeenCalledWith(waiting, registration);
        expect(waiting.postMessage).toHaveBeenCalledTimes(1);
        expect(waiting.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    });

    it("asks again on the next poll and on visibilitychange after a no", async () => {
        const waiting = fakeWorker("installed");
        stubRegistration(registrationWith(null, waiting));
        const answers = [false, false, true];
        const activateWaiting = vi.fn(() => answers.shift() ?? false);

        await registerServiceWorker({
            url: "/sw.js",
            autoUpdate: true,
            updateIntervalMs: 1000,
            reloadOnActivate: false,
            activateWaiting,
        });
        await vi.advanceTimersByTimeAsync(0);
        expect(waiting.postMessage).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(1000);
        expect(waiting.postMessage).not.toHaveBeenCalled();

        document.dispatchEvent(new Event("visibilitychange"));
        await vi.advanceTimersByTimeAsync(0);

        expect(activateWaiting).toHaveBeenCalledTimes(3);
        expect(waiting.postMessage).toHaveBeenCalledTimes(1);
    });

    it("treats a throwing activateWaiting as a no", async () => {
        const waiting = fakeWorker("installed");
        stubRegistration(registrationWith(null, waiting));

        await registerServiceWorker({
            url: "/sw.js",
            autoUpdate: true,
            reloadOnActivate: false,
            activateWaiting: () => {
                throw new Error("busy");
            },
        });
        await vi.advanceTimersByTimeAsync(0);

        expect(waiting.postMessage).not.toHaveBeenCalled();
    });

    it("does not activate a worker that left waiting while the answer was pending", async () => {
        const waiting = fakeWorker("installed");
        stubRegistration(registrationWith(null, waiting));
        let answer: (value: boolean) => void = () => undefined;

        await registerServiceWorker({
            url: "/sw.js",
            autoUpdate: true,
            reloadOnActivate: false,
            activateWaiting: () => new Promise<boolean>((resolve) => (answer = resolve)),
        });
        waiting.state = "redundant";
        answer(true);
        await vi.advanceTimersByTimeAsync(0);

        expect(waiting.postMessage).not.toHaveBeenCalled();
    });

    it("is ignored without autoUpdate", async () => {
        const waiting = fakeWorker("installed");
        stubRegistration(registrationWith(null, waiting));
        const activateWaiting = vi.fn().mockReturnValue(true);

        await registerServiceWorker({ url: "/sw.js", activateWaiting });
        await vi.advanceTimersByTimeAsync(0);

        expect(activateWaiting).not.toHaveBeenCalled();
        expect(waiting.postMessage).not.toHaveBeenCalled();
    });

    it("never offers a first install, where there is no controller", async () => {
        const waiting = fakeWorker("installed");
        stubRegistration(registrationWith(null, waiting));
        Object.assign(navigator.serviceWorker, { controller: null });
        const activateWaiting = vi.fn().mockReturnValue(true);

        await registerServiceWorker({
            url: "/sw.js",
            autoUpdate: true,
            reloadOnActivate: false,
            activateWaiting,
        });
        await vi.advanceTimersByTimeAsync(0);

        expect(activateWaiting).not.toHaveBeenCalled();
    });
});
