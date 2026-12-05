import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useServiceWorkerUpdate } from "./use-service-worker-update";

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

function stubRegistration(registration: object): void {
    Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value: {
            register: vi.fn().mockResolvedValue(registration),
            controller: {},
            addEventListener: vi.fn(),
        },
    });
}

afterEach(() => vi.useRealTimers());

describe("useServiceWorkerUpdate — workers whose updatefound the page never saw (#861)", () => {
    it("offers the update of a worker still installing when register() resolved", async () => {
        const installing = fakeWorker("installing");
        stubRegistration({
            active: {},
            installing,
            waiting: null,
            addEventListener: vi.fn(),
        });

        const { result } = renderHook(() => useServiceWorkerUpdate({ url: "/sw.js" }));
        await waitFor(() => expect(result.current.registration).not.toBeNull());
        expect(result.current.updateAvailable).toBe(false);

        act(() => {
            installing.state = "installed";
            installing.fire("statechange");
        });
        expect(result.current.updateAvailable).toBe(true);

        act(() => result.current.applyUpdate());
        expect(installing.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    });

    it("offers the update of a worker that reached waiting unseen, on the next poll", async () => {
        vi.useFakeTimers();
        const registration: { waiting: FakeWorker | null } & Record<string, unknown> = {
            active: {},
            installing: null,
            waiting: null,
            update: vi.fn().mockResolvedValue(undefined),
            addEventListener: vi.fn(),
        };
        stubRegistration(registration);

        const { result } = renderHook(() =>
            useServiceWorkerUpdate({
                url: "/sw.js",
                autoUpdate: true,
                updateIntervalMs: 1000,
                reloadOnActivate: false,
            }),
        );
        await act(() => vi.advanceTimersByTimeAsync(0));
        expect(result.current.updateAvailable).toBe(false);

        registration.waiting = fakeWorker("installed");
        await act(() => vi.advanceTimersByTimeAsync(1000));

        expect(result.current.updateAvailable).toBe(true);
    });
});
