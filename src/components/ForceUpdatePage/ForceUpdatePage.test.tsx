import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { findA11yViolations, formatA11yViolations } from "../../../test/a11y";
import { I18nProvider } from "@/i18n";
import { ForceUpdatePage } from "./ForceUpdatePage";

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("ForceUpdatePage", () => {
    it("renders the pt-BR defaults as the main landmark with an h1", () => {
        render(<ForceUpdatePage />);
        expect(screen.getByRole("main")).toBeInTheDocument();
        expect(
            screen.getByRole("heading", { level: 1, name: "Atualização necessária" }),
        ).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Atualizar" })).toBeInTheDocument();
    });

    it("reloads the page when no onUpdate is given", () => {
        const reload = vi.fn();
        vi.stubGlobal("location", { ...window.location, reload });
        render(<ForceUpdatePage />);
        fireEvent.click(screen.getByRole("button", { name: "Atualizar" }));
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it("calls onUpdate, shows the spinner while it is pending, and reports a rejection to onError", async () => {
        let fail: (error: Error) => void = () => {};
        const onUpdate = vi.fn(
            () =>
                new Promise<void>((_resolve, reject) => {
                    fail = reject;
                }),
        );
        const onError = vi.fn();
        render(<ForceUpdatePage onUpdate={onUpdate} onError={onError} />);
        await act(async () => {
            fireEvent.click(screen.getByRole("button", { name: "Atualizar" }));
        });
        expect(onUpdate).toHaveBeenCalledTimes(1);
        expect(screen.getByRole("button", { name: /Atualizar/ })).toHaveAttribute(
            "aria-busy",
            "true",
        );
        const error = new Error("sw gone");
        await act(async () => {
            fail(error);
        });
        expect(onError).toHaveBeenCalledWith(error);
        expect(screen.getByRole("button", { name: "Atualizar" })).not.toHaveAttribute(
            "aria-busy",
            "true",
        );
    });

    it("shows the current and minimum versions", () => {
        render(<ForceUpdatePage currentVersion="1.2.3" minimumVersion="2.0.0" />);
        expect(screen.getByText("Atual: 1.2.3 · Mínima: 2.0.0")).toBeInTheDocument();
    });

    it("blocks by default and offers Agora não only when dismissible with onDismiss", () => {
        const onDismiss = vi.fn();
        const { unmount } = render(<ForceUpdatePage onDismiss={onDismiss} />);
        expect(screen.queryByRole("button", { name: "Agora não" })).toBeNull();
        unmount();
        render(<ForceUpdatePage dismissible onDismiss={onDismiss} dismissLabel="Depois" />);
        fireEvent.click(screen.getByRole("button", { name: "Depois" }));
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it("speaks English under an en provider", () => {
        render(
            <I18nProvider locale="en" messages={{ en: {} }}>
                <ForceUpdatePage minimumVersion="2.0.0" />
            </I18nProvider>,
        );
        expect(screen.getByRole("heading", { name: "Update required" })).toBeInTheDocument();
        expect(screen.getByText("Minimum: 2.0.0")).toBeInTheDocument();
    });

    it("has no axe violations", async () => {
        const { container } = render(
            <ForceUpdatePage
                currentVersion="1.0.0"
                minimumVersion="2.0.0"
                dismissible
                onDismiss={() => {}}
            />,
        );
        const violations = await findA11yViolations(container);
        expect(violations, formatA11yViolations(violations)).toEqual([]);
    });
});
