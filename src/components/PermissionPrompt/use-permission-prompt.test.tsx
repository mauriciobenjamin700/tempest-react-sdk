import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { ModalsProvider, useModals } from "@/components/ModalsManager";
import type { PermissionDriver, PermissionStatus } from "@/hooks/permission-driver";
import type { PermissionAsk } from "@/hooks/permission-gate";
import { restorePermissionStubs, stubProperty } from "../../../test/permission-mocks";
import { PERMISSION_PROMPT_DISMISSED_KEY } from "./cooldown";
import { usePermissionPrompt } from "./use-permission-prompt";

const DAY_MS = 24 * 60 * 60 * 1000;

let ask: PermissionAsk;
let closeAll: () => void;

function Harness(): null {
    ask = usePermissionPrompt().ask;
    closeAll = useModals().closeAll;
    return null;
}

function mount(): ReturnType<typeof render> {
    return render(
        <ModalsProvider>
            <Harness />
        </ModalsProvider>,
    );
}

function driverOf(status: PermissionStatus): PermissionDriver & {
    request: ReturnType<typeof vi.fn<() => Promise<PermissionStatus>>>;
} {
    return {
        get: async () => status,
        request: vi.fn(async (): Promise<PermissionStatus> => "granted"),
    };
}

beforeAll(() => import("./ask-with"));

beforeEach(() => localStorage.clear());

afterEach(() => {
    restorePermissionStubs();
    vi.restoreAllMocks();
});

describe("usePermissionPrompt", () => {
    it("throws a MissingProviderError outside a ModalsProvider", () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        expect(() => renderHook(() => usePermissionPrompt())).toThrow(
            expect.objectContaining({
                name: "MissingProviderError",
                hook: "usePermissionPrompt",
                provider: "ModalsProvider",
            }),
        );
    });

    it("resolves the status the browser answered", async () => {
        const user = userEvent.setup();
        mount();
        const result = ask("camera", { driver: driverOf("prompt") });
        await user.click(await screen.findByRole("button", { name: "Permitir" }));
        await expect(result).resolves.toBe("granted");
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("resolves granted without showing anything when already granted", async () => {
        mount();
        await expect(ask("camera", { driver: driverOf("granted") })).resolves.toBe("granted");
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("rejects when the permission could not be asked", async () => {
        const user = userEvent.setup();
        mount();
        const driver = driverOf("prompt");
        driver.request.mockRejectedValue(new Error("no camera"));
        const result = ask("camera", { driver });
        const settled = expect(result).rejects.toThrow("no camera");
        await user.click(await screen.findByRole("button", { name: "Permitir" }));
        await settled;
    });

    it("shares one prompt between asks for the same permission", async () => {
        const user = userEvent.setup();
        mount();
        const driver = driverOf("prompt");
        const first = ask("geolocation", { driver });
        const second = ask("location", { driver });
        expect(await screen.findAllByRole("dialog")).toHaveLength(1);
        await user.click(screen.getByRole("button", { name: "Permitir" }));
        await expect(Promise.all([first, second])).resolves.toEqual(["granted", "granted"]);
        expect(driver.request).toHaveBeenCalledTimes(1);

        void ask("geolocation", { driver });
        expect(await screen.findByRole("dialog")).toBeInTheDocument();
    });

    it("closeAll() resolves the current status without asking the browser", async () => {
        mount();
        const driver = driverOf("prompt");
        const result = ask("camera", { driver });
        await screen.findByRole("dialog");
        act(() => closeAll());
        await expect(result).resolves.toBe("prompt");
        expect(driver.request).not.toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("unmounting the provider settles the pending ask", async () => {
        const { unmount } = mount();
        const result = ask("camera", { driver: driverOf("prompt") });
        await screen.findByRole("dialog");
        unmount();
        await expect(result).resolves.toBe("prompt");
    });
});

describe("usePermissionPrompt — cooldownDays", () => {
    it("does not show the prompt again until the days pass", async () => {
        const user = userEvent.setup();
        mount();
        const options = { driver: driverOf("prompt"), cooldownDays: 7 };
        const first = ask("notifications", options);
        await user.click(await screen.findByRole("button", { name: "Agora não" }));
        await first;

        await expect(ask("notifications", options)).resolves.toBe("prompt");
        expect(screen.queryByRole("dialog")).toBeNull();

        localStorage.setItem(
            `${PERMISSION_PROMPT_DISMISSED_KEY}/notifications`,
            String(Date.now() - 8 * DAY_MS),
        );
        void ask("notifications", options);
        expect(await screen.findByRole("dialog")).toBeInTheDocument();
    });

    it("is off by default, and only a dismissal starts it", async () => {
        const user = userEvent.setup();
        mount();
        const first = ask("camera", { driver: driverOf("prompt") });
        await user.click(await screen.findByRole("button", { name: "Agora não" }));
        await first;
        const second = ask("camera", { driver: driverOf("prompt"), cooldownDays: 7 });
        await user.click(await screen.findByRole("button", { name: "Permitir" }));
        await second;
        expect(localStorage).toHaveLength(0);
    });

    it("keeps the dismissal in the given storage", async () => {
        const user = userEvent.setup();
        mount();
        const kept = new Map<string, string>();
        const storage = {
            getItem: async (key: string): Promise<string | null> => kept.get(key) ?? null,
            setItem: async (key: string, value: string): Promise<void> => void kept.set(key, value),
        };
        const options = { driver: driverOf("prompt"), cooldownDays: 1, storage };
        const first = ask("location", options);
        await user.click(await screen.findByRole("button", { name: "Agora não" }));
        await first;
        await waitFor(() =>
            expect([...kept.keys()]).toEqual([`${PERMISSION_PROMPT_DISMISSED_KEY}/geolocation`]),
        );
        await expect(ask("geolocation", options)).resolves.toBe("prompt");
    });

    it("shows the prompt when the storage throws", async () => {
        const user = userEvent.setup();
        const blocked = (): never => {
            throw new DOMException("blocked", "SecurityError");
        };
        stubProperty(window, "localStorage", { getItem: blocked, setItem: blocked });
        mount();
        const result = ask("camera", { driver: driverOf("prompt"), cooldownDays: 7 });
        await user.click(await screen.findByRole("button", { name: "Agora não" }));
        await expect(result).resolves.toBe("prompt");
    });
});
