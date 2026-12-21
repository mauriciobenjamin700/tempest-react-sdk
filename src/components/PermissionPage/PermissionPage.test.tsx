import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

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
import { currentPermissionBrowser, detectPermissionBrowser } from "./browser-family";
import { PermissionPage } from "./PermissionPage";

afterEach(() => {
    restorePermissionStubs();
    vi.restoreAllMocks();
});

async function settledHeading(): Promise<HTMLElement> {
    return screen.findByRole("heading", { level: 2 });
}

describe("PermissionPage — states", () => {
    it("shows a spinner, not the gate, while the first read is pending", () => {
        installPermissionQuery({ camera: "granted" });
        installGetUserMedia(async () => fakeMediaStream().stream);
        render(
            <PermissionPage permission="camera">
                <p>Scanner</p>
            </PermissionPage>,
        );
        expect(screen.getByRole("status")).toHaveAccessibleName("Verificando a permissão");
        expect(screen.queryByText("Scanner")).not.toBeInTheDocument();
    });

    it("renders children when granted, and calls onGranted once", async () => {
        installPermissionQuery({ camera: "granted" });
        installGetUserMedia(async () => fakeMediaStream().stream);
        const onGranted = vi.fn();
        const { rerender } = render(
            <PermissionPage permission="camera" onGranted={onGranted}>
                <p>Scanner</p>
            </PermissionPage>,
        );
        expect(await screen.findByText("Scanner")).toBeInTheDocument();
        rerender(
            <PermissionPage permission="camera" onGranted={onGranted}>
                <p>Scanner</p>
            </PermissionPage>,
        );
        expect(onGranted).toHaveBeenCalledTimes(1);
    });

    it("renders nothing when granted without children", async () => {
        installPermissionQuery({ geolocation: "granted" });
        stubProperty(navigator, "geolocation", { getCurrentPosition: vi.fn() });
        const onGranted = vi.fn();
        const { container } = render(
            <PermissionPage permission="geolocation" onGranted={onGranted} />,
        );
        await waitFor(() => expect(onGranted).toHaveBeenCalled());
        expect(container).toBeEmptyDOMElement();
    });

    it("explains and asks on prompt, without prompting on mount", async () => {
        installPermissionQuery({ camera: "prompt" });
        const getUserMedia = installGetUserMedia(async () => fakeMediaStream().stream);
        render(
            <PermissionPage permission="camera">
                <p>Scanner</p>
            </PermissionPage>,
        );
        expect(await settledHeading()).toHaveTextContent("Acesso à câmera");
        expect(
            screen.getByText("Precisamos da câmera para capturar fotos e escanear códigos."),
        ).toBeInTheDocument();
        expect(getUserMedia).not.toHaveBeenCalled();

        await userEvent.click(screen.getByRole("button", { name: "Permitir" }));

        expect(await screen.findByText("Scanner")).toBeInTheDocument();
        expect(getUserMedia).toHaveBeenCalledTimes(1);
    });

    it("treats unknown like prompt: asking is the only way to find out", async () => {
        stubProperty(navigator, "permissions", undefined);
        installGetUserMedia(async () => fakeMediaStream().stream);
        render(<PermissionPage permission="microphone" />);
        expect(await settledHeading()).toHaveTextContent("Acesso ao microfone");
        expect(screen.getByRole("button", { name: "Permitir" })).toBeInTheDocument();
    });

    it("shows the browser's steps and a re-check button when denied", async () => {
        const permissions = installPermissionQuery({ microphone: "denied" });
        installGetUserMedia(async () => fakeMediaStream().stream);
        render(
            <PermissionPage permission="microphone" browser="chromium">
                <p>Gravador</p>
            </PermissionPage>,
        );
        await settledHeading();
        expect(screen.queryByRole("button", { name: "Permitir" })).not.toBeInTheDocument();
        const steps = screen.getAllByRole("listitem").map((item) => item.textContent);
        expect(steps).toEqual([
            "Toque ou clique no ícone à esquerda do endereço do site (cadeado ou ajustes).",
            "Abra “Permissões” ou “Configurações do site” e mude Microfone para “Permitir”.",
            "Volte para esta página e toque em “Verificar de novo”.",
        ]);

        permissions.status("microphone").state = "granted";
        await userEvent.click(screen.getByRole("button", { name: "Verificar de novo" }));

        expect(await screen.findByText("Gravador")).toBeInTheDocument();
    });

    it("opens by itself when the settings change while denied", async () => {
        const permissions = installPermissionQuery({ camera: "denied" });
        installGetUserMedia(async () => fakeMediaStream().stream);
        render(
            <PermissionPage permission="camera">
                <p>Scanner</p>
            </PermissionPage>,
        );
        await settledHeading();
        act(() => permissions.change("camera", "granted"));
        expect(await screen.findByText("Scanner")).toBeInTheDocument();
    });

    it("says why and offers no button when the browser cannot ask", async () => {
        stubProperty(globalThis, "Notification", undefined);
        stubProperty(navigator, "permissions", undefined);
        render(<PermissionPage permission="notifications" />);
        expect(await settledHeading()).toHaveTextContent("Ativar notificações");
        expect(screen.getByText(/adicione o app à tela de início/)).toBeInTheDocument();
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("shows the error and retries back to the prompt when the device is missing", async () => {
        installPermissionQuery({ camera: "prompt" });
        installGetUserMedia(async () => {
            throw domError("NotFoundError");
        });
        render(<PermissionPage permission="camera" retryLabel="De novo" />);
        await settledHeading();
        await userEvent.click(screen.getByRole("button", { name: "Permitir" }));

        expect(await settledHeading()).toHaveTextContent("Não foi possível pedir a permissão");
        await userEvent.click(screen.getByRole("button", { name: "De novo" }));
        expect(await screen.findByRole("button", { name: "Permitir" })).toBeInTheDocument();
    });

    it("uses the geolocation copy for the native SDK's location alias", async () => {
        installPermissionQuery({ geolocation: "prompt" });
        stubProperty(navigator, "geolocation", { getCurrentPosition: vi.fn() });
        render(<PermissionPage permission="location" />);
        expect(await settledHeading()).toHaveTextContent("Acesso à localização");
    });
});

describe("PermissionPage — overrides", () => {
    it("takes title, rationale, labels, icon, className and style", async () => {
        installPermissionQuery({ camera: "prompt" });
        installGetUserMedia(async () => fakeMediaStream().stream);
        const { container } = render(
            <PermissionPage
                permission="camera"
                title="Câmera do ingresso"
                rationale="Para ler o QR do ingresso."
                allowLabel="Usar câmera"
                icon={<span data-testid="custom-icon" />}
                className="extra"
                style={{ minHeight: 320 }}
            />,
        );
        expect(await settledHeading()).toHaveTextContent("Câmera do ingresso");
        expect(screen.getByText("Para ler o QR do ingresso.")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Usar câmera" })).toBeInTheDocument();
        expect(screen.getByTestId("custom-icon")).toBeInTheDocument();
        const root = container.firstElementChild as HTMLElement;
        expect(root).toHaveClass("extra");
        expect(root.style.minHeight).toBe("320px");
    });

    it("hides the icon with null", async () => {
        installPermissionQuery({ camera: "prompt" });
        installGetUserMedia(async () => fakeMediaStream().stream);
        const { container } = render(<PermissionPage permission="camera" icon={null} />);
        await settledHeading();
        expect(container.querySelector("svg")).toBeNull();
    });

    it("replaces the steps with instructions, and keeps the rationale when denied", async () => {
        installPermissionQuery({ camera: "denied" });
        installGetUserMedia(async () => fakeMediaStream().stream);
        render(
            <PermissionPage
                permission="camera"
                rationale="Sem câmera não há leitura do QR."
                instructions={<p>Fale com o suporte.</p>}
                recheckLabel="Já liberei"
                errorTitle="x"
                errorDescription="y"
            />,
        );
        await settledHeading();
        expect(screen.getByText("Sem câmera não há leitura do QR.")).toBeInTheDocument();
        expect(screen.getByText("Fale com o suporte.")).toBeInTheDocument();
        expect(screen.queryByRole("list")).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Já liberei" })).toBeInTheDocument();
    });

    it("uses the custom error texts", async () => {
        installPermissionQuery({ camera: "prompt" });
        installGetUserMedia(async () => {
            throw domError("NotReadableError");
        });
        render(
            <PermissionPage
                permission="camera"
                errorTitle="Câmera ocupada"
                errorDescription="Feche o outro app."
            />,
        );
        await settledHeading();
        await userEvent.click(screen.getByRole("button", { name: "Permitir" }));
        expect(await screen.findByText("Câmera ocupada")).toBeInTheDocument();
        expect(screen.getByText("Feche o outro app.")).toBeInTheDocument();
    });

    it.each([
        ["firefox", "Remova o bloqueio de Câmera no “×” ao lado dele."],
        ["safari", "Mude Câmera para “Permitir”."],
        ["ios", "Mude Câmera para “Permitir”."],
        ["other", "Abra as configurações do site no menu do navegador."],
    ] as const)("shows the %s steps", async (browser, step) => {
        installPermissionQuery({ camera: "denied" });
        installGetUserMedia(async () => fakeMediaStream().stream);
        render(<PermissionPage permission="camera" browser={browser} />);
        await settledHeading();
        expect(screen.getByRole("list")).toHaveAttribute("data-browser", browser);
        expect(screen.getByText(step)).toBeInTheDocument();
    });

    it("speaks English under an English I18nProvider", async () => {
        installPermissionQuery({ notifications: "denied" });
        stubProperty(globalThis, "Notification", { permission: "denied" });
        render(
            <I18nProvider locale="en" messages={{ en: {} }} storageKey={null}>
                <PermissionPage permission="notifications" browser="chromium" />
            </I18nProvider>,
        );
        expect(await settledHeading()).toHaveTextContent("Turn on notifications");
        expect(
            screen.getByText(
                "Open “Permissions” or “Site settings” and set Notifications to “Allow”.",
            ),
        ).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Check again" })).toBeInTheDocument();
    });
});

describe("PermissionPage — accessibility", () => {
    it.each(["prompt", "denied"] as const)("has no axe violations (%s)", async (state) => {
        installPermissionQuery({ camera: state });
        installGetUserMedia(async () => fakeMediaStream().stream);
        const { container } = render(<PermissionPage permission="camera" browser="chromium" />);
        const heading = await settledHeading();
        expect(heading.closest("section")).toHaveAccessibleName(heading.textContent ?? "");
        const violations = await findA11yViolations(container);
        expect(violations, formatA11yViolations(violations)).toEqual([]);
    });
});

describe("detectPermissionBrowser", () => {
    it.each([
        [
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            0,
            "chromium",
        ],
        [
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
            0,
            "chromium",
        ],
        [
            "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
            5,
            "chromium",
        ],
        ["Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", 0, "firefox"],
        [
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
            0,
            "safari",
        ],
        [
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
            5,
            "ios",
        ],
        [
            "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
            5,
            "ios",
        ],
        ["curl/8.0", 0, "other"],
    ] as const)("%s → %s", (ua, touch, expected) => {
        expect(detectPermissionBrowser(ua, touch)).toBe(expected);
    });

    it("reads the running browser, and answers other without a navigator", () => {
        expect(currentPermissionBrowser()).toBe(
            detectPermissionBrowser(navigator.userAgent, navigator.maxTouchPoints),
        );
        vi.stubGlobal("navigator", undefined);
        expect(currentPermissionBrowser()).toBe("other");
        vi.unstubAllGlobals();
    });
});
