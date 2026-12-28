import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PermissionDriver, PermissionStatus } from "@/hooks/permission-driver";
import { I18nProvider } from "@/i18n/I18nProvider";
import { findA11yViolations, formatA11yViolations } from "../../../test/a11y";
import {
    domError,
    fakeMediaStream,
    installGetUserMedia,
    installPermissionQuery,
    restorePermissionStubs,
    stubProperty,
} from "../../../test/permission-mocks";
import { PermissionPrompt, type PermissionPromptProps } from "./PermissionPrompt";

afterEach(() => {
    restorePermissionStubs();
    vi.restoreAllMocks();
});

interface Handlers {
    onClose: ReturnType<typeof vi.fn<() => void>>;
    onResult: ReturnType<typeof vi.fn<NonNullable<PermissionPromptProps["onResult"]>>>;
}

function handlers(): Handlers {
    return { onClose: vi.fn(), onResult: vi.fn() };
}

function driverOf(status: PermissionStatus): PermissionDriver & {
    get: ReturnType<typeof vi.fn<() => Promise<PermissionStatus>>>;
    request: ReturnType<typeof vi.fn<() => Promise<PermissionStatus>>>;
} {
    return {
        get: vi.fn(async () => status),
        request: vi.fn(async (): Promise<PermissionStatus> => "granted"),
    };
}

describe("PermissionPrompt — the soft ask", () => {
    it("explains before the browser is asked", async () => {
        installPermissionQuery({ camera: "prompt" });
        const getUserMedia = installGetUserMedia(async () => fakeMediaStream().stream);
        render(<PermissionPrompt permission="camera" open {...handlers()} />);

        const dialog = await screen.findByRole("dialog", { name: "Acesso à câmera" });
        expect(dialog).toHaveTextContent("Precisamos da câmera");
        expect(getUserMedia).not.toHaveBeenCalled();
    });

    it("asks the browser on Permitir, inside the click", async () => {
        const user = userEvent.setup();
        installPermissionQuery({ camera: "prompt" });
        const { stream, tracks } = fakeMediaStream();
        const getUserMedia = installGetUserMedia(async () => stream);
        const on = handlers();
        render(<PermissionPrompt permission="camera" open {...on} />);

        await user.click(await screen.findByRole("button", { name: "Permitir" }));
        await waitFor(() => expect(on.onClose).toHaveBeenCalledTimes(1));
        expect(getUserMedia).toHaveBeenCalledTimes(1);
        expect(on.onResult).toHaveBeenCalledExactlyOnceWith("granted", "system");
        expect(tracks[0]?.stop).toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it.each<[string, (user: ReturnType<typeof userEvent.setup>) => Promise<void>]>([
        ["Agora não", (user) => user.click(screen.getByRole("button", { name: "Agora não" }))],
        ["Escape", (user) => user.keyboard("{Escape}")],
        [
            "the backdrop",
            (user) => user.click(screen.getByRole("dialog").parentElement as HTMLElement),
        ],
    ])("%s never reaches the browser", async (_name, dismiss) => {
        const user = userEvent.setup();
        installPermissionQuery({ camera: "prompt" });
        const getUserMedia = installGetUserMedia(async () => fakeMediaStream().stream);
        const on = handlers();
        render(<PermissionPrompt permission="camera" open {...on} />);

        await screen.findByRole("dialog");
        await dismiss(user);
        expect(on.onResult).toHaveBeenCalledExactlyOnceWith("prompt", "dismissed");
        expect(on.onClose).toHaveBeenCalledTimes(1);
        expect(getUserMedia).not.toHaveBeenCalled();
    });

    it("shows nothing when the permission is already granted", async () => {
        const driver = driverOf("granted");
        const on = handlers();
        render(<PermissionPrompt permission="camera" open driver={driver} {...on} />);

        await waitFor(() => expect(on.onClose).toHaveBeenCalledTimes(1));
        expect(on.onResult).toHaveBeenCalledExactlyOnceWith("granted", "already");
        expect(driver.request).not.toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("cannot be closed or answered twice while the browser's prompt is up", async () => {
        const user = userEvent.setup();
        let answer: (status: PermissionStatus) => void = () => undefined;
        const driver = driverOf("prompt");
        driver.request.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
        const on = handlers();
        render(<PermissionPrompt permission="camera" open driver={driver} {...on} />);

        await user.click(await screen.findByRole("button", { name: "Permitir" }));
        await user.keyboard("{Escape}");
        await user.click(screen.getByRole("dialog").parentElement as HTMLElement);
        expect(screen.getByRole("button", { name: "Agora não" })).toBeDisabled();
        expect(on.onResult).not.toHaveBeenCalled();
        expect(driver.request).toHaveBeenCalledTimes(1);

        await act(async () => answer("denied"));
        expect(on.onResult).toHaveBeenCalledExactlyOnceWith("denied", "system");
    });

    it("ends when the grant is seen before the request answers", async () => {
        const user = userEvent.setup();
        const driver = driverOf("prompt");
        driver.request.mockImplementation(() => new Promise(() => undefined));
        const on = handlers();
        render(<PermissionPrompt permission="geolocation" open driver={driver} {...on} />);

        await user.click(await screen.findByRole("button", { name: "Permitir" }));
        await act(async () => window.dispatchEvent(new Event("focus")));
        expect(on.onResult).not.toHaveBeenCalled();
        driver.get.mockResolvedValue("granted");
        await act(async () => window.dispatchEvent(new Event("focus")));
        expect(on.onResult).toHaveBeenCalledExactlyOnceWith("granted", "system");
    });

    it("notices the grant by itself when the browser fires no event for it", async () => {
        const user = userEvent.setup();
        const driver = driverOf("prompt");
        driver.request.mockImplementation(() => new Promise(() => undefined));
        const on = handlers();
        render(<PermissionPrompt permission="geolocation" open driver={driver} {...on} />);

        await user.click(await screen.findByRole("button", { name: "Permitir" }));
        driver.get.mockResolvedValue("granted");
        await waitFor(() => expect(on.onClose).toHaveBeenCalledTimes(1), { timeout: 3000 });
        expect(on.onResult).toHaveBeenCalledExactlyOnceWith("granted", "system");
    });

    it("hands a failure that is not a refusal to onError", async () => {
        const user = userEvent.setup();
        installPermissionQuery({ camera: "prompt" });
        installGetUserMedia(async () => Promise.reject(domError("NotFoundError")));
        const on = handlers();
        const onError = vi.fn();
        render(<PermissionPrompt permission="camera" open onError={onError} {...on} />);

        await user.click(await screen.findByRole("button", { name: "Permitir" }));
        await waitFor(() => expect(on.onClose).toHaveBeenCalledTimes(1));
        expect(onError).toHaveBeenCalledWith(expect.objectContaining({ name: "NotFoundError" }));
        expect(on.onResult).not.toHaveBeenCalled();
    });

    it("warns in development when nobody handles the failure", async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        const driver = driverOf("prompt");
        driver.get.mockRejectedValue("boom");
        const on = handlers();
        render(<PermissionPrompt permission="camera" open driver={driver} {...on} />);
        await waitFor(() => expect(on.onClose).toHaveBeenCalledTimes(1));
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining("[PermissionPrompt]"),
            expect.objectContaining({ message: "boom" }),
        );
    });

    it("starts over each time it opens, and reports nothing for a cycle closed from outside", async () => {
        const driver = driverOf("prompt");
        const on = handlers();
        const { rerender } = render(
            <PermissionPrompt permission="camera" open driver={driver} {...on} />,
        );
        await screen.findByRole("dialog");
        rerender(<PermissionPrompt permission="camera" open={false} driver={driver} {...on} />);
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(on.onResult).not.toHaveBeenCalled();
        rerender(<PermissionPrompt permission="camera" open driver={driver} {...on} />);
        expect(await screen.findByRole("dialog")).toBeInTheDocument();
        expect(driver.get).toHaveBeenCalledTimes(2);
    });
});

describe("PermissionPrompt — blocked", () => {
    it("shows the steps instead of a button that cannot work", async () => {
        const driver = driverOf("denied");
        render(<PermissionPrompt permission="camera" open driver={driver} {...handlers()} />);

        expect(await screen.findByRole("dialog")).toHaveTextContent(/bloque/i);
        expect(screen.getAllByRole("listitem").length).toBeGreaterThan(0);
        expect(screen.queryByRole("button", { name: "Permitir" })).toBeNull();
        expect(screen.getByRole("button", { name: "Verificar de novo" })).toBeInTheDocument();
    });

    it.each<[string, () => void]>([
        ["the window regains focus", () => window.dispatchEvent(new Event("focus"))],
        ["the tab is visible again", () => document.dispatchEvent(new Event("visibilitychange"))],
    ])("ends when %s and the permission is granted", async (_name, comeBack) => {
        const driver = driverOf("denied");
        const on = handlers();
        render(<PermissionPrompt permission="camera" open driver={driver} {...on} />);
        await screen.findByRole("dialog");

        await act(async () => comeBack());
        expect(on.onResult).not.toHaveBeenCalled();
        driver.get.mockResolvedValue("granted");
        await act(async () => comeBack());
        expect(on.onResult).toHaveBeenCalledExactlyOnceWith("granted", "settings");
        expect(driver.request).not.toHaveBeenCalled();
    });

    it("follows the Permissions API change event, and stops listening when it ends", async () => {
        const permissions = installPermissionQuery({ camera: "denied" });
        installGetUserMedia(async () => fakeMediaStream().stream);
        const on = handlers();
        const { unmount } = render(<PermissionPrompt permission="camera" open {...on} />);
        await screen.findByRole("button", { name: "Verificar de novo" });
        await act(async () => permissions.change("camera", "prompt"));
        expect(screen.getByRole("button", { name: "Permitir" })).toBeInTheDocument();
        unmount();
        await waitFor(() => expect(permissions.status("camera").listeners.size).toBe(0));
    });

    it("reads again on Verificar de novo", async () => {
        const user = userEvent.setup();
        const driver = driverOf("denied");
        const on = handlers();
        render(<PermissionPrompt permission="camera" open driver={driver} {...on} />);
        const recheck = await screen.findByRole("button", { name: "Verificar de novo" });
        await user.click(recheck);
        expect(driver.get).toHaveBeenCalledTimes(2);
        expect(screen.getByRole("dialog")).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Agora não" }));
        expect(on.onResult).toHaveBeenCalledExactlyOnceWith("denied", "dismissed");
    });
});

describe("PermissionPrompt — unsupported", () => {
    it("says why and only closes when the browser has no API for it", async () => {
        const user = userEvent.setup();
        stubProperty(navigator, "mediaDevices", undefined);
        const on = handlers();
        render(<PermissionPrompt permission="camera" open {...on} />);

        expect(await screen.findByRole("dialog")).toHaveTextContent(/HTTPS/);
        expect(screen.queryByRole("button", { name: "Permitir" })).toBeNull();
        await user.click(screen.getByRole("button", { name: "Fechar" }));
        expect(on.onResult).toHaveBeenCalledExactlyOnceWith("unknown", "dismissed");
    });
});

describe("PermissionPrompt — content", () => {
    it("replaces texts, buttons and icon", async () => {
        render(
            <PermissionPrompt
                permission="camera"
                open
                driver={driverOf("prompt")}
                title="Escanear o ingresso"
                rationale="Só durante a leitura."
                labels={{ allow: "Continuar", notNow: "Depois" }}
                icon={<span data-testid="mine" />}
                {...handlers()}
            />,
        );
        const dialog = await screen.findByRole("dialog", { name: "Escanear o ingresso" });
        expect(dialog).toHaveTextContent("Só durante a leitura.");
        expect(screen.getByRole("button", { name: "Continuar" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Depois" })).toBeInTheDocument();
        expect(screen.getByTestId("mine")).toBeInTheDocument();
    });

    it("keeps the catalog denied text when only rationale is passed (#984)", async () => {
        render(
            <PermissionPrompt
                permission="camera"
                open
                driver={driverOf("denied")}
                rationale="Só durante a leitura."
                {...handlers()}
            />,
        );
        const dialog = await screen.findByRole("dialog", { name: "Acesso à câmera" });
        expect(dialog).toHaveTextContent(/bloqueado neste navegador/i);
        expect(dialog).not.toHaveTextContent("Só durante a leitura.");
    });

    it("replaces only the blocked variant copy with deniedRationale (#984)", async () => {
        const props = {
            permission: "camera" as const,
            open: true,
            rationale: "Texto do pré-pedido.",
            deniedRationale: "A câmera está bloqueada para o app.",
        };
        const { unmount } = render(
            <PermissionPrompt {...props} driver={driverOf("prompt")} {...handlers()} />,
        );
        const promptDialog = await screen.findByRole("dialog", { name: "Acesso à câmera" });
        expect(promptDialog).toHaveTextContent("Texto do pré-pedido.");
        expect(promptDialog).not.toHaveTextContent("A câmera está bloqueada para o app.");
        unmount();

        render(<PermissionPrompt {...props} driver={driverOf("denied")} {...handlers()} />);
        const deniedDialog = await screen.findByRole("dialog", { name: "Acesso à câmera" });
        expect(deniedDialog).toHaveTextContent("A câmera está bloqueada para o app.");
        expect(deniedDialog).not.toHaveTextContent("Texto do pré-pedido.");
    });

    it("icon={null} renders no badge", async () => {
        render(
            <PermissionPrompt
                permission="camera"
                open
                driver={driverOf("prompt")}
                icon={null}
                {...handlers()}
            />,
        );
        expect((await screen.findByRole("dialog")).querySelector("svg")).toBeNull();
    });

    it("locale picks the language over the I18nProvider", async () => {
        const props = { permission: "camera", open: true, driver: driverOf("prompt") } as const;
        const { rerender } = render(
            <I18nProvider
                locale="pt-BR"
                messages={{ "pt-BR": { "tempest.permission.allow": "Liberar" } }}
            >
                <PermissionPrompt {...props} {...handlers()} />
            </I18nProvider>,
        );
        expect(await screen.findByRole("button", { name: "Liberar" })).toBeInTheDocument();
        rerender(
            <I18nProvider
                locale="pt-BR"
                messages={{ "pt-BR": { "tempest.permission.allow": "Liberar" } }}
            >
                <PermissionPrompt {...props} {...handlers()} locale="en" />
            </I18nProvider>,
        );
        expect(screen.getByRole("button", { name: "Allow" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Not now" })).toBeInTheDocument();
    });

    it.each(["sheet", "dialog"] as const)("has no axe violations as a %s", async (presentation) => {
        for (const status of ["prompt", "denied"] as const) {
            const { baseElement, unmount } = render(
                <PermissionPrompt
                    permission="camera"
                    open
                    presentation={presentation}
                    driver={driverOf(status)}
                    {...handlers()}
                />,
            );
            await screen.findByRole("dialog");
            const violations = await findA11yViolations(baseElement);
            expect(violations, formatA11yViolations(violations)).toEqual([]);
            unmount();
        }
    });
});
