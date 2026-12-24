import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
    domError,
    fakeMediaStream,
    fakePermissionStatus,
    installGetUserMedia,
    installPermissionQuery,
    restorePermissionStubs,
    stubProperty,
    type FakePermissionStatus,
} from "../../test/permission-mocks";
import { isPermissionSupported } from "./permission-driver";
import {
    usePermissionStatus,
    type PermissionKind,
    type PermissionStatus,
} from "./use-permission-status";

afterEach(() => {
    restorePermissionStubs();
    vi.restoreAllMocks();
});

let latest: ReturnType<typeof usePermissionStatus> | null = null;

function Probe({ permission }: { permission: PermissionKind }) {
    const state = usePermissionStatus(permission);
    latest = state;
    return (
        <div>
            <span data-testid="status">{state.status}</span>
            <span data-testid="loading">{String(state.isLoading)}</span>
            <span data-testid="supported">{String(state.supported)}</span>
            <span data-testid="error">{state.error?.name ?? ""}</span>
        </div>
    );
}

interface DeferredQuery {
    resolveNext: (status: FakePermissionStatus) => void;
}

/**
 * Replace the Permissions API with one whose answers the test releases in call
 * order, to settle reads out of order with a prop change.
 *
 * @returns `resolveNext`, which answers the oldest pending query.
 */
function deferredQuery(): DeferredQuery {
    const waiting: Array<(status: FakePermissionStatus) => void> = [];
    stubProperty(navigator, "permissions", {
        query: vi.fn(
            () =>
                new Promise<FakePermissionStatus>((resolve) => {
                    waiting.push(resolve);
                }),
        ),
    });
    return {
        resolveNext: (status: FakePermissionStatus): void => {
            waiting.shift()?.(status);
        },
    };
}

async function settled(): Promise<void> {
    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("false"));
}

describe("usePermissionStatus — reading", () => {
    it.each(["prompt", "granted", "denied"] as const)(
        "reports %s from the Permissions API without prompting",
        async (state) => {
            installPermissionQuery({ camera: state });
            const getUserMedia = installGetUserMedia(async () => fakeMediaStream().stream);

            render(<Probe permission="camera" />);
            await settled();

            expect(screen.getByTestId("status")).toHaveTextContent(state);
            expect(getUserMedia).not.toHaveBeenCalled();
        },
    );

    it("starts loading, so nothing flashes before the first read", () => {
        installPermissionQuery({ camera: "granted" });
        render(<Probe permission="camera" />);
        expect(screen.getByTestId("loading")).toHaveTextContent("true");
    });

    it("reads unknown when the browser has no Permissions API", async () => {
        stubProperty(navigator, "permissions", undefined);
        render(<Probe permission="microphone" />);
        await settled();
        expect(screen.getByTestId("status")).toHaveTextContent("unknown");
    });

    it("reads unknown when the query rejects the name (Firefox < 132 for camera)", async () => {
        installPermissionQuery({ geolocation: "granted" });
        render(<Probe permission="camera" />);
        await settled();
        expect(screen.getByTestId("status")).toHaveTextContent("unknown");
    });

    it("queries geolocation for the native SDK's location alias", async () => {
        const permissions = installPermissionQuery({ geolocation: "denied" });
        render(<Probe permission="location" />);
        await settled();
        expect(permissions.query).toHaveBeenCalledWith({ name: "geolocation" });
        expect(screen.getByTestId("status")).toHaveTextContent("denied");
    });

    it("reads notifications from Notification.permission, mapping default to prompt", async () => {
        stubProperty(globalThis, "Notification", { permission: "default" });
        stubProperty(navigator, "permissions", undefined);
        render(<Probe permission="notifications" />);
        await settled();
        expect(screen.getByTestId("status")).toHaveTextContent("prompt");
        expect(screen.getByTestId("supported")).toHaveTextContent("true");
    });

    it("prefers Notification.permission over a disagreeing query", async () => {
        stubProperty(globalThis, "Notification", { permission: "denied" });
        installPermissionQuery({ notifications: "prompt" });
        render(<Probe permission="notifications" />);
        await settled();
        expect(screen.getByTestId("status")).toHaveTextContent("denied");
    });
});

describe("usePermissionStatus — following changes", () => {
    it("follows a change made in the site settings", async () => {
        const permissions = installPermissionQuery({ camera: "denied" });
        render(<Probe permission="camera" />);
        await settled();

        act(() => permissions.change("camera", "granted"));

        await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("granted"));
    });

    it("re-reads when the tab becomes visible, since Safari never fires change", async () => {
        const permissions = installPermissionQuery({ microphone: "denied" });
        render(<Probe permission="microphone" />);
        await settled();

        permissions.status("microphone").state = "prompt";
        stubProperty(document, "visibilityState", "visible");
        act(() => {
            document.dispatchEvent(new Event("visibilitychange"));
        });

        await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("prompt"));
    });

    it("ignores visibilitychange while the tab is hidden", async () => {
        const permissions = installPermissionQuery({ microphone: "denied" });
        render(<Probe permission="microphone" />);
        await settled();
        const calls = permissions.query.mock.calls.length;

        stubProperty(document, "visibilityState", "hidden");
        act(() => {
            document.dispatchEvent(new Event("visibilitychange"));
        });

        expect(permissions.query).toHaveBeenCalledTimes(calls);
    });

    it("removes both listeners on unmount", async () => {
        const permissions = installPermissionQuery({ camera: "prompt" });
        const removeSpy = vi.spyOn(document, "removeEventListener");
        const { unmount } = render(<Probe permission="camera" />);
        await settled();
        expect(permissions.status("camera").listeners.size).toBe(1);

        unmount();

        expect(permissions.status("camera").listeners.size).toBe(0);
        expect(removeSpy).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    });

    it("moves the subscription when the permission prop changes", async () => {
        const permissions = installPermissionQuery({ camera: "prompt", microphone: "granted" });
        const { rerender } = render(<Probe permission="camera" />);
        await settled();

        rerender(<Probe permission="microphone" />);
        await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("granted"));

        expect(permissions.status("camera").listeners.size).toBe(0);
        expect(permissions.status("microphone").listeners.size).toBe(1);
    });

    it("drops a granted status and loads again when the permission prop changes", async () => {
        installPermissionQuery({ camera: "granted" });
        const { rerender } = render(<Probe permission="camera" />);
        await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("granted"));

        const pending = deferredQuery();
        rerender(<Probe permission="microphone" />);
        expect(screen.getByTestId("status")).toHaveTextContent("unknown");
        expect(screen.getByTestId("loading")).toHaveTextContent("true");

        await act(async () => pending.resolveNext(fakePermissionStatus("prompt")));
        expect(screen.getByTestId("status")).toHaveTextContent("prompt");
        expect(screen.getByTestId("loading")).toHaveTextContent("false");
    });

    it("ignores a refresh that settles after the permission prop changed", async () => {
        installPermissionQuery({ camera: "granted" });
        const { rerender } = render(<Probe permission="camera" />);
        await settled();

        const pending = deferredQuery();
        let stale: Promise<PermissionStatus> | undefined;
        act(() => {
            stale = latest?.refresh();
        });
        rerender(<Probe permission="microphone" />);

        await act(async () => {
            pending.resolveNext(fakePermissionStatus("granted"));
            await stale;
        });
        expect(screen.getByTestId("status")).toHaveTextContent("unknown");
        expect(screen.getByTestId("loading")).toHaveTextContent("true");

        await act(async () => pending.resolveNext(fakePermissionStatus("denied")));
        expect(screen.getByTestId("status")).toHaveTextContent("denied");
        expect(screen.getByTestId("loading")).toHaveTextContent("false");
    });

    it("does not subscribe when unmounted before the query answers", async () => {
        const status = fakePermissionStatus("prompt");
        let answer: (value: FakePermissionStatus) => void = () => undefined;
        stubProperty(navigator, "permissions", {
            query: () => new Promise<FakePermissionStatus>((resolve) => (answer = resolve)),
        });
        const { unmount } = render(<Probe permission="camera" />);
        unmount();
        await act(async () => answer(status));
        expect(status.listeners.size).toBe(0);
    });
});

describe("usePermissionStatus — requesting", () => {
    it("asks for the camera with getUserMedia and stops every track", async () => {
        installPermissionQuery({ camera: "prompt" });
        const { stream, tracks } = fakeMediaStream();
        const getUserMedia = installGetUserMedia(async () => stream);
        render(<Probe permission="camera" />);
        await settled();

        let result: PermissionStatus | undefined;
        await act(async () => {
            result = await latest?.request();
        });

        expect(getUserMedia).toHaveBeenCalledWith({ video: true });
        expect(tracks.every((track) => track.stop.mock.calls.length === 1)).toBe(true);
        expect(result).toBe("granted");
        expect(screen.getByTestId("status")).toHaveTextContent("granted");
    });

    it("asks for the microphone with audio constraints", async () => {
        installPermissionQuery({ microphone: "prompt" });
        const getUserMedia = installGetUserMedia(async () => fakeMediaStream().stream);
        render(<Probe permission="microphone" />);
        await settled();
        await act(async () => {
            await latest?.request();
        });
        expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    });

    it("lands on denied when the refusal is confirmed by the query", async () => {
        const permissions = installPermissionQuery({ camera: "prompt" });
        installGetUserMedia(async () => {
            permissions.status("camera").state = "denied";
            throw domError("NotAllowedError");
        });
        render(<Probe permission="camera" />);
        await settled();

        await act(async () => {
            await latest?.request();
        });

        expect(screen.getByTestId("status")).toHaveTextContent("denied");
        expect(latest?.canAskAgain).toBe(false);
    });

    it("stays on prompt when the prompt was dismissed (NotAllowedError, query still prompt)", async () => {
        installPermissionQuery({ camera: "prompt" });
        installGetUserMedia(async () => {
            throw domError("NotAllowedError");
        });
        render(<Probe permission="camera" />);
        await settled();

        await act(async () => {
            await latest?.request();
        });

        expect(screen.getByTestId("status")).toHaveTextContent("prompt");
        expect(latest?.canAskAgain).toBe(true);
    });

    it("lands on denied after a refusal when there is no query to consult", async () => {
        stubProperty(navigator, "permissions", undefined);
        installGetUserMedia(async () => {
            throw domError("NotAllowedError");
        });
        render(<Probe permission="microphone" />);
        await settled();
        await act(async () => {
            await latest?.request();
        });
        expect(screen.getByTestId("status")).toHaveTextContent("denied");
    });

    it("keeps a missing device as an error, not as a denial", async () => {
        installPermissionQuery({ camera: "prompt" });
        installGetUserMedia(async () => {
            throw domError("NotFoundError");
        });
        render(<Probe permission="camera" />);
        await settled();

        await act(async () => {
            await latest?.request();
        });

        expect(screen.getByTestId("error")).toHaveTextContent("NotFoundError");
        expect(screen.getByTestId("status")).toHaveTextContent("prompt");

        await act(async () => {
            await latest?.refresh();
        });
        expect(screen.getByTestId("error")).toHaveTextContent("");
    });

    it("wraps a non-Error rejection", async () => {
        stubProperty(navigator, "permissions", undefined);
        installGetUserMedia(() => Promise.reject("boom"));
        render(<Probe permission="camera" />);
        await settled();
        await act(async () => {
            await latest?.request();
        });
        expect(latest?.error?.message).toBe("boom");
    });

    it("keeps a granted request when a later re-read says prompt (ask-every-visit browsers)", async () => {
        const permissions = installPermissionQuery({ camera: "prompt" });
        installGetUserMedia(async () => fakeMediaStream().stream);
        render(<Probe permission="camera" />);
        await settled();
        await act(async () => {
            await latest?.request();
        });

        act(() => permissions.change("camera", "prompt"));
        await act(async () => {
            await latest?.refresh();
        });
        expect(screen.getByTestId("status")).toHaveTextContent("granted");

        act(() => permissions.change("camera", "denied"));
        await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("denied"));
    });

    it("lets the request's answer win over a re-read started while the prompt was open", async () => {
        const permissions = installPermissionQuery({ camera: "prompt" });
        let allow: () => void = () => undefined;
        installGetUserMedia(
            () =>
                new Promise<MediaStream>((resolve) => {
                    allow = () => resolve(fakeMediaStream().stream);
                }),
        );
        render(<Probe permission="camera" />);
        await settled();

        let pending: Promise<PermissionStatus> | undefined;
        act(() => {
            pending = latest?.request();
        });
        stubProperty(document, "visibilityState", "visible");
        act(() => {
            document.dispatchEvent(new Event("visibilitychange"));
        });
        expect(permissions.status("camera").state).toBe("prompt");
        await act(async () => {
            allow();
            await pending;
        });

        expect(screen.getByTestId("status")).toHaveTextContent("granted");
    });

    it("asks for geolocation with getCurrentPosition", async () => {
        installPermissionQuery({ geolocation: "prompt" });
        const getCurrentPosition = vi.fn((success: () => void) => success());
        stubProperty(navigator, "geolocation", { getCurrentPosition });
        render(<Probe permission="geolocation" />);
        await settled();

        await act(async () => {
            await latest?.request();
        });

        expect(getCurrentPosition).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("status")).toHaveTextContent("granted");
    });

    it.each([
        [1, "denied"],
        [2, "granted"],
        [3, "granted"],
    ] as const)("maps a geolocation error code %i to %s", async (code, expected) => {
        const permissions = installPermissionQuery({ geolocation: "prompt" });
        stubProperty(navigator, "geolocation", {
            getCurrentPosition: (_ok: () => void, fail: (error: { code: number }) => void) => {
                if (code === 1) permissions.status("geolocation").state = "denied";
                fail({ code });
            },
        });
        render(<Probe permission="location" />);
        await settled();
        await act(async () => {
            await latest?.request();
        });
        expect(screen.getByTestId("status")).toHaveTextContent(expected);
    });

    it("asks for notifications with the promise form of requestPermission", async () => {
        const requestPermission = vi.fn(async () => "granted" as NotificationPermission);
        stubProperty(globalThis, "Notification", { permission: "default", requestPermission });
        stubProperty(navigator, "permissions", undefined);
        render(<Probe permission="notifications" />);
        await settled();
        await act(async () => {
            await latest?.request();
        });
        expect(screen.getByTestId("status")).toHaveTextContent("granted");
    });

    it("accepts the callback form of requestPermission (old Safari) and maps default to prompt", async () => {
        const requestPermission = vi.fn((callback: (value: NotificationPermission) => void) => {
            callback("default");
            return undefined;
        });
        stubProperty(globalThis, "Notification", { permission: "default", requestPermission });
        stubProperty(navigator, "permissions", undefined);
        render(<Probe permission="notifications" />);
        await settled();
        await act(async () => {
            await latest?.request();
        });
        expect(screen.getByTestId("status")).toHaveTextContent("prompt");
    });

    it("does nothing when the browser cannot ask", async () => {
        installPermissionQuery({ camera: "prompt" });
        stubProperty(navigator, "mediaDevices", undefined);
        render(<Probe permission="camera" />);
        await settled();
        expect(screen.getByTestId("supported")).toHaveTextContent("false");
        let result: PermissionStatus | undefined;
        await act(async () => {
            result = await latest?.request();
        });
        expect(result).toBe("prompt");
    });
});

describe("isPermissionSupported", () => {
    it("checks the API each permission needs", () => {
        stubProperty(navigator, "mediaDevices", { getUserMedia: () => undefined });
        stubProperty(navigator, "geolocation", undefined);
        stubProperty(globalThis, "Notification", undefined);
        expect(isPermissionSupported("camera")).toBe(true);
        expect(isPermissionSupported("microphone")).toBe(true);
        expect(isPermissionSupported("geolocation")).toBe(false);
        expect(isPermissionSupported("location")).toBe(false);
        expect(isPermissionSupported("notifications")).toBe(false);
    });
});
