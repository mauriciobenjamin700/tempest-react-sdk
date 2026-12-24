import { act, renderHook, screen, waitFor, type RenderHookResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, type ReactNode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { useMicrophone } from "@/audio";
import { useCameraStream } from "@/capture";
import { ModalsProvider } from "@/components/ModalsManager";
import { usePermissionPrompt } from "@/components/PermissionPrompt";
import { createPositionTracker, usePositionTracker } from "@/geo";
import { usePushSubscription, WebPushClient, WebPushPermissionDeniedError } from "@/push";
import {
    domError,
    fakeMediaStream,
    installGetUserMedia,
    installPermissionQuery,
    restorePermissionStubs,
    stubProperty,
} from "../../test/permission-mocks";
import { useGeolocation } from "./use-geolocation";
import { useMediaPermission } from "./use-media-permission";

const VALID_VAPID_KEY =
    "BAABAgMEBQYHCAkKCwwNDg8QERITFBUWFxgZGhscHR4fICEiIyQlJicoKSorLC0uLzAxMjM0NTY3ODk6Ozw9Pj8";

const POSITION = {
    coords: { latitude: -23.5, longitude: -46.6, accuracy: 5 },
    timestamp: 1,
} as GeolocationPosition;

function wrapper({ children }: { children: ReactNode }): ReactNode {
    return <ModalsProvider>{children}</ModalsProvider>;
}

function mount<T>(hook: () => T): RenderHookResult<T, unknown> {
    return renderHook(hook, { wrapper });
}

async function press(name: "Permitir" | "Agora não"): Promise<void> {
    await userEvent.setup().click(await screen.findByRole("button", { name }));
}

interface GeolocationStub {
    getCurrentPosition: Mock<(ok: PositionCallback, fail: PositionErrorCallback) => void>;
    watchPosition: Mock<(ok: PositionCallback, fail: PositionErrorCallback) => number>;
    clearWatch: Mock<(id: number) => void>;
}

function installGeolocation(): GeolocationStub {
    const stub: GeolocationStub = {
        getCurrentPosition: vi.fn((ok) => ok(POSITION)),
        watchPosition: vi.fn((ok) => {
            ok(POSITION);
            return 7;
        }),
        clearWatch: vi.fn(),
    };
    stubProperty(navigator, "geolocation", stub);
    return stub;
}

function installPush(permission: NotificationPermission): {
    requestPermission: Mock<() => Promise<NotificationPermission>>;
    subscribe: Mock<() => Promise<unknown>>;
} {
    const notification = {
        permission,
        requestPermission: vi.fn(async (): Promise<NotificationPermission> => {
            notification.permission = "granted";
            return "granted";
        }),
    };
    const subscribe = vi.fn(async () => ({ toJSON: () => ({ endpoint: "https://push/x" }) }));
    stubProperty(globalThis, "Notification", notification);
    stubProperty(globalThis, "PushManager", function () {});
    stubProperty(navigator, "serviceWorker", {
        ready: Promise.resolve({
            pushManager: { getSubscription: async () => null, subscribe },
        }),
    });
    return { requestPermission: notification.requestPermission, subscribe };
}

beforeAll(() =>
    Promise.all([
        import("@/components/PermissionPrompt/ask-with"),
        import("./permission-capture"),
        import("./permission-position"),
    ]),
);

beforeEach(() => {
    stubProperty(window, "isSecureContext", true);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
});

afterEach(() => {
    restorePermissionStubs();
    vi.restoreAllMocks();
});

describe("prompt outside a ModalsProvider", () => {
    it.each<[string, () => unknown]>([
        ["useGeolocation", () => useGeolocation({ prompt: true })],
        ["usePositionTracker", () => usePositionTracker({ prompt: true })],
        ["useCameraStream", () => useCameraStream({ prompt: true })],
        ["useMicrophone", () => useMicrophone({ prompt: true })],
        ["useMediaPermission", () => useMediaPermission("camera", { prompt: true })],
        [
            "usePushSubscription",
            () => usePushSubscription({ vapidPublicKey: "k", onSubscribe: vi.fn(), prompt: true }),
        ],
    ])("%s throws a MissingProviderError naming the option", (hook, run) => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        expect(() => renderHook(run)).toThrow(
            expect.objectContaining({
                name: "MissingProviderError",
                hook,
                provider: "ModalsProvider",
                message: expect.stringContaining("`prompt`"),
            }),
        );
    });
});

describe("useGeolocation({ prompt })", () => {
    it("asks the browser right away without it", () => {
        const geolocation = installGeolocation();
        const { result } = renderHook(() => useGeolocation());
        expect(geolocation.getCurrentPosition).toHaveBeenCalledTimes(1);
        expect(result.current.coords).toEqual(POSITION.coords);
    });

    it.each([false, true])("Agora não never reads a position (watch: %s)", async (watch) => {
        installPermissionQuery({ geolocation: "prompt" });
        const geolocation = installGeolocation();
        const { result } = mount(() => useGeolocation({ watch, prompt: true }));
        expect(result.current.loading).toBe(true);
        await press("Agora não");
        await waitFor(() => expect(result.current.error?.code).toBe(1));
        expect(result.current.loading).toBe(false);
        expect(geolocation.getCurrentPosition).not.toHaveBeenCalled();
        expect(geolocation.watchPosition).not.toHaveBeenCalled();
    });

    it("Permitir makes the hook's own read, once", async () => {
        installPermissionQuery({ geolocation: "prompt" });
        const geolocation = installGeolocation();
        const { result } = mount(() => useGeolocation({ enableHighAccuracy: true, prompt: true }));
        await press("Permitir");
        await waitFor(() => expect(result.current.coords).toEqual(POSITION.coords));
        expect(geolocation.getCurrentPosition).toHaveBeenCalledExactlyOnceWith(
            expect.any(Function),
            expect.any(Function),
            { enableHighAccuracy: true },
        );
    });

    it("keeps the browser's refusal, and clears a watch on unmount", async () => {
        installPermissionQuery({ geolocation: "prompt" });
        const geolocation = installGeolocation();
        geolocation.watchPosition.mockImplementation((_ok, fail) => {
            fail({ code: 1, message: "denied by the browser" } as GeolocationPositionError);
            return 9;
        });
        const { result, unmount } = mount(() => useGeolocation({ watch: true, prompt: true }));
        await press("Permitir");
        await waitFor(() => expect(result.current.error?.message).toBe("denied by the browser"));
        unmount();
        expect(geolocation.clearWatch).toHaveBeenCalledWith(9);
    });

    it("reads without a prompt when the permission is already granted", async () => {
        installPermissionQuery({ geolocation: "granted" });
        installGeolocation();
        const { result } = mount(() => useGeolocation({ prompt: true }));
        await waitFor(() => expect(result.current.coords).toEqual(POSITION.coords));
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("keeps the browser's own error when the reading fails after Permitir", async () => {
        installPermissionQuery({ geolocation: "prompt" });
        installGeolocation().getCurrentPosition.mockImplementation((_ok, fail) =>
            fail({ code: 3, message: "timeout" } as GeolocationPositionError),
        );
        const { result } = mount(() => useGeolocation({ prompt: true }));
        await press("Permitir");
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(result.current.error).toMatchObject({ code: 3, message: "timeout" });
    });

    it("uses the prompt options it is given", async () => {
        installPermissionQuery({ geolocation: "prompt" });
        installGeolocation();
        mount(() => useGeolocation({ prompt: { title: "Lojas por perto" } }));
        expect(await screen.findByRole("dialog", { name: "Lojas por perto" })).toBeInTheDocument();
    });
});

describe("a position request the browser never answers", () => {
    const NEVER = (): number => 3;

    it("closes the prompt when the hook goes away", async () => {
        installPermissionQuery({ geolocation: "prompt" });
        const geolocation = installGeolocation();
        geolocation.watchPosition.mockImplementation(NEVER);
        const { rerender } = renderHook(
            ({ disabled }: { disabled: boolean }) =>
                useGeolocation({ watch: true, disabled, prompt: true }),
            { wrapper, initialProps: { disabled: false } },
        );
        await press("Permitir");
        await waitFor(() => expect(geolocation.watchPosition).toHaveBeenCalledTimes(1));
        expect(screen.getByRole("dialog")).toBeInTheDocument();
        rerender({ disabled: true });
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(geolocation.clearWatch).toHaveBeenCalledWith(3);
    });

    it("closes the prompt when the tracker stops, and start() asks again", async () => {
        installPermissionQuery({ geolocation: "prompt" });
        const geolocation = installGeolocation();
        geolocation.watchPosition.mockImplementation(NEVER);
        const { result } = mount(() => usePositionTracker({ prompt: true }));
        act(() => result.current.start());
        await press("Permitir");
        await waitFor(() => expect(geolocation.watchPosition).toHaveBeenCalledTimes(1));
        act(() => result.current.stop());
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(result.current.status).toBe("idle");
        expect(result.current.lastError).toBeNull();
        act(() => result.current.start());
        expect(await screen.findByRole("dialog")).toBeInTheDocument();
    });

    it("stops waiting after 30 s, and leaves the reading running", async () => {
        vi.useFakeTimers();
        try {
            installPermissionQuery({ geolocation: "prompt" });
            const geolocation = installGeolocation();
            geolocation.watchPosition.mockImplementation(NEVER);
            const answers: string[] = [];
            const tracker = createPositionTracker({
                prompt: async (_kind, options) => {
                    const status = (await options?.driver?.request()) ?? "unknown";
                    answers.push(status);
                    return status;
                },
            });
            tracker.start();
            await vi.advanceTimersByTimeAsync(29_000);
            expect(answers).toEqual([]);
            await vi.advanceTimersByTimeAsync(2_000);
            expect(answers).toEqual(["prompt"]);
            expect(tracker.status).toBe("tracking");
            expect(tracker.lastError).toBeNull();
            expect(geolocation.clearWatch).not.toHaveBeenCalled();
        } finally {
            vi.useRealTimers();
        }
    });
});

describe("StrictMode", () => {
    it("shows one prompt for the two mounts and still reads the position", async () => {
        installPermissionQuery({ geolocation: "prompt" });
        installGeolocation();
        const { result } = renderHook(() => useGeolocation({ prompt: true }), {
            wrapper: ({ children }: { children: ReactNode }) => (
                <StrictMode>
                    <ModalsProvider>{children}</ModalsProvider>
                </StrictMode>
            ),
        });
        expect(await screen.findAllByRole("dialog")).toHaveLength(1);
        await press("Permitir");
        await waitFor(() => expect(result.current.coords).toEqual(POSITION.coords));
        expect(result.current.error).toBeNull();
        expect(screen.queryByRole("dialog")).toBeNull();
    });
});

describe("createPositionTracker({ prompt })", () => {
    it("Agora não never watches, and reports a refusal", async () => {
        installPermissionQuery({ geolocation: "prompt" });
        const geolocation = installGeolocation();
        const { result } = mount(() => usePermissionPrompt());
        const onError = vi.fn();
        const tracker = createPositionTracker({
            prompt: { ask: result.current.ask, title: "Rastrear a entrega" },
            onError,
        });
        tracker.start();
        tracker.start();
        expect(tracker.status).toBe("idle");
        expect(await screen.findAllByRole("dialog", { name: "Rastrear a entrega" })).toHaveLength(
            1,
        );
        await press("Agora não");
        await waitFor(() => expect(tracker.status).toBe("error"));
        expect(tracker.lastError?.code).toBe(1);
        expect(onError).toHaveBeenCalledTimes(1);
        expect(geolocation.watchPosition).not.toHaveBeenCalled();

        tracker.start();
        await press("Permitir");
        await waitFor(() => expect(tracker.points).toHaveLength(1));
        expect(tracker.status).toBe("tracking");
        expect(geolocation.watchPosition).toHaveBeenCalledTimes(1);
        tracker.stop();
        expect(geolocation.clearWatch).toHaveBeenCalledWith(7);
    });

    it("stop() while the prompt is up cancels the start", async () => {
        const geolocation = installGeolocation();
        let answer: (status: "granted") => void = () => undefined;
        const tracker = createPositionTracker({
            prompt: () => new Promise((resolve) => (answer = resolve)),
        });
        tracker.start();
        tracker.stop();
        await act(async () => answer("granted"));
        expect(tracker.status).toBe("idle");
        expect(geolocation.watchPosition).not.toHaveBeenCalled();
    });

    it("reports a prompt that failed as position unavailable", async () => {
        installGeolocation();
        const tracker = createPositionTracker({ prompt: async () => Promise.reject("boom") });
        tracker.start();
        await waitFor(() => expect(tracker.lastError?.code).toBe(2));
        expect(tracker.lastError?.message).toContain("boom");
    });
});

describe("usePositionTracker({ prompt })", () => {
    it("asks through the prompt on start()", async () => {
        installPermissionQuery({ geolocation: "prompt" });
        const geolocation = installGeolocation();
        const { result } = mount(() => usePositionTracker({ prompt: true }));
        act(() => result.current.start());
        await press("Agora não");
        await waitFor(() => expect(result.current.lastError?.code).toBe(1));
        expect(geolocation.watchPosition).not.toHaveBeenCalled();
        act(() => result.current.start());
        await press("Permitir");
        await waitFor(() => expect(result.current.isTracking).toBe(true));
        expect(result.current.points).toHaveLength(1);
    });
});

describe("push with prompt", () => {
    it("WebPushClient: Agora não never asks and ends as denied", async () => {
        const push = installPush("default");
        const { result } = mount(() => usePermissionPrompt());
        const client = new WebPushClient({
            vapidPublicKey: VALID_VAPID_KEY,
            onSubscribe: vi.fn(),
        });
        const subscribing = client.subscribe({ prompt: result.current.ask });
        const refused = expect(subscribing).rejects.toBeInstanceOf(WebPushPermissionDeniedError);
        await press("Agora não");
        await refused;
        expect(push.requestPermission).not.toHaveBeenCalled();
        expect(push.subscribe).not.toHaveBeenCalled();
    });

    it("WebPushClient: Permitir asks once and returns the permission", async () => {
        const push = installPush("default");
        const { result } = mount(() => usePermissionPrompt());
        const client = new WebPushClient({
            vapidPublicKey: VALID_VAPID_KEY,
            onSubscribe: vi.fn(),
        });
        const asking = client.requestPermission({
            prompt: { ask: result.current.ask, title: "Avisos do pedido" },
        });
        expect(await screen.findByRole("dialog", { name: "Avisos do pedido" })).toBeVisible();
        await press("Permitir");
        await expect(asking).resolves.toBe("granted");
        expect(push.requestPermission).toHaveBeenCalledTimes(1);
    });

    it("usePushSubscription: subscribe() goes through the prompt and stays an event handler", async () => {
        const push = installPush("default");
        const onSubscribe = vi.fn();
        const { result } = mount(() =>
            usePushSubscription({ vapidPublicKey: VALID_VAPID_KEY, onSubscribe, prompt: true }),
        );
        let subscribing: Promise<void> = Promise.resolve();
        act(() => {
            subscribing = result.current.subscribe();
            subscribing.catch(() => undefined);
        });
        await press("Agora não");
        await waitFor(() =>
            expect(result.current.error).toBeInstanceOf(WebPushPermissionDeniedError),
        );
        expect(push.requestPermission).not.toHaveBeenCalled();

        act(() => {
            subscribing = result.current.subscribe();
        });
        await press("Permitir");
        await waitFor(() => expect(onSubscribe).toHaveBeenCalledTimes(1));
        await act(async () => subscribing);
    });
});

describe("useCameraStream({ prompt })", () => {
    it("Agora não never opens the camera, and retry() asks again", async () => {
        installPermissionQuery({ camera: "prompt" });
        const { stream, tracks } = fakeMediaStream();
        const getUserMedia = installGetUserMedia(async () => stream);
        const video = document.createElement("video");
        const { result, unmount } = mount(() => {
            const camera = useCameraStream({ prompt: true });
            camera.videoRef.current = video;
            return camera;
        });
        await press("Agora não");
        await waitFor(() => expect(result.current.status).toBe("error"));
        expect(result.current.error?.kind).toBe("permission-denied");
        expect(getUserMedia).not.toHaveBeenCalled();

        act(() => result.current.retry());
        await press("Permitir");
        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(getUserMedia).toHaveBeenCalledTimes(1);
        expect(tracks[0]?.stop).not.toHaveBeenCalled();
        unmount();
        expect(tracks[0]?.stop).toHaveBeenCalled();
    });

    it("keeps the kind of a failure that is not a refusal", async () => {
        installPermissionQuery({ camera: "prompt" });
        installGetUserMedia(async () => Promise.reject(new DOMException("none", "NotFoundError")));
        const { result } = mount(() => useCameraStream({ prompt: true }));
        await press("Permitir");
        await waitFor(() => expect(result.current.error?.kind).toBe("no-camera"));
    });

    it("answered after the component left, it opens nothing that stays open", async () => {
        installPermissionQuery({ camera: "prompt" });
        const { stream, tracks } = fakeMediaStream();
        const getUserMedia = installGetUserMedia(async () => stream);
        const { rerender } = renderHook(
            ({ enabled }: { enabled: boolean }) => useCameraStream({ enabled, prompt: true }),
            { wrapper, initialProps: { enabled: true } },
        );
        await screen.findByRole("dialog");
        rerender({ enabled: false });
        await press("Permitir");
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(getUserMedia).toHaveBeenCalledTimes(1);
        expect(tracks[0]?.stop).toHaveBeenCalled();
    });
});

describe("useMicrophone({ prompt })", () => {
    it("Agora não never opens the microphone, and start() asks again", async () => {
        installPermissionQuery({ microphone: "prompt" });
        const { stream } = fakeMediaStream();
        const getUserMedia = installGetUserMedia(async () => stream);
        const { result } = mount(() => useMicrophone({ prompt: true, echoCancellation: false }));
        act(() => result.current.start());
        expect(result.current.status).toBe("requesting");
        await press("Agora não");
        await waitFor(() => expect(result.current.status).toBe("error"));
        expect(result.current.error?.kind).toBe("permission-denied");
        expect(getUserMedia).not.toHaveBeenCalled();

        act(() => result.current.start());
        await press("Permitir");
        await waitFor(() => expect(result.current.stream).toBe(stream));
        expect(getUserMedia).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                audio: expect.objectContaining({ echoCancellation: false }),
            }),
        );
    });
});

describe("useMediaPermission().request()", () => {
    it("asks the browser right away without prompt", async () => {
        const permissions = installPermissionQuery({ camera: "prompt" });
        const { stream, tracks } = fakeMediaStream();
        installGetUserMedia(async () => {
            permissions.status("camera").state = "granted";
            return stream;
        });
        const { result } = renderHook(() => useMediaPermission("camera"));
        await waitFor(() => expect(result.current.state).toBe("prompt"));
        await act(async () => {
            await expect(result.current.request()).resolves.toBe("granted");
        });
        expect(result.current.state).toBe("granted");
        expect(tracks[0]?.stop).toHaveBeenCalled();
    });

    it("with prompt, Agora não never reaches the browser", async () => {
        installPermissionQuery({ microphone: "prompt" });
        const getUserMedia = installGetUserMedia(async () => fakeMediaStream().stream);
        const { result } = mount(() => useMediaPermission("microphone", { prompt: true }));
        const asking = result.current.request();
        await press("Agora não");
        await expect(asking).resolves.toBe("prompt");
        expect(getUserMedia).not.toHaveBeenCalled();
    });

    it("rejects when there is no device", async () => {
        installPermissionQuery({ camera: "prompt" });
        installGetUserMedia(async () => Promise.reject(domError("NotFoundError")));
        const { result } = renderHook(() => useMediaPermission("camera"));
        await act(async () => {
            await expect(result.current.request()).rejects.toMatchObject({ name: "NotFoundError" });
        });
    });
});
