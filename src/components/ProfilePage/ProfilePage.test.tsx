import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { findA11yViolations, formatA11yViolations } from "../../../test/a11y";
import { I18nProvider } from "@/i18n/I18nProvider";
import { AppShell } from "../AppShell";
import { ProfilePage } from "./ProfilePage";
import type { ProfileSection } from "./ProfilePage";

const SECTIONS: ProfileSection[] = [
    {
        title: "Conta",
        items: [
            { id: "plan", label: "Plano", value: "Pro" },
            { id: "security", label: "Segurança", subtitle: "Senha e 2FA", onPress: vi.fn() },
        ],
    },
];

/**
 * A promise whose settlement the test controls.
 *
 * @returns The promise and its resolve/reject handles.
 */
function deferred(): {
    promise: Promise<void>;
    resolve: () => void;
    reject: (error: Error) => void;
} {
    let resolve: () => void = () => undefined;
    let reject: (error: Error) => void = () => undefined;
    const promise = new Promise<void>((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

describe("ProfilePage", () => {
    it("shows the initials when there is no photo, with the name as the level-1 heading", () => {
        render(
            <ProfilePage
                user={{ name: "Maria Silva", email: "maria@example.com", subtitle: "Admin" }}
            />,
        );
        expect(screen.getByRole("main")).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 1, name: "Maria Silva" })).toBeInTheDocument();
        expect(screen.getByText("MS")).toBeInTheDocument();
        expect(screen.getByText("maria@example.com")).toBeInTheDocument();
        expect(screen.getByText("Admin")).toBeInTheDocument();
        expect(document.querySelector("img")).toBeNull();
    });

    it("shows the photo when avatarUrl is given, hidden from assistive technology", () => {
        const { container } = render(
            <ProfilePage user={{ name: "Ana", avatarUrl: "https://example.com/ana.png" }} />,
        );
        const img = container.querySelector("img");
        expect(img).toHaveAttribute("src", "https://example.com/ana.png");
        expect(img?.closest("[aria-hidden]")).not.toBeNull();
        expect(screen.queryByRole("img")).toBeNull();
    });

    it("renders section titles one level below the name, and rows as a list", () => {
        render(<ProfilePage user={{ name: "Ana" }} sections={SECTIONS} headingLevel={2} />);
        expect(screen.getByRole("heading", { level: 3, name: "Conta" })).toBeInTheDocument();
        const list = screen.getByRole("list");
        expect(within(list).getAllByRole("listitem")).toHaveLength(2);
        expect(within(list).getByText("Pro")).toBeInTheDocument();
    });

    it("makes a row with onPress a named button and calls it", () => {
        const onPress = vi.fn();
        render(
            <ProfilePage
                user={{ name: "Ana" }}
                sections={[{ items: [{ id: "lang", label: "Idioma", value: "pt-BR", onPress }] }]}
            />,
        );
        fireEvent.click(screen.getByRole("button", { name: /Idioma/ }));
        expect(onPress).toHaveBeenCalledTimes(1);
    });

    it("renders every section when two share a title, without a duplicate-key warning", () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
        render(
            <ProfilePage
                user={{ name: "Ana" }}
                sections={[
                    { title: "Conta", items: [{ id: "a", label: "Primeira" }] },
                    { title: "Conta", items: [{ id: "b", label: "Segunda" }] },
                ]}
            />,
        );
        expect(screen.getByText("Primeira")).toBeInTheDocument();
        expect(screen.getByText("Segunda")).toBeInTheDocument();
        expect(error).not.toHaveBeenCalled();
        error.mockRestore();
    });

    it("keeps a row without onPress static", () => {
        render(<ProfilePage user={{ name: "Ana" }} sections={SECTIONS} />);
        expect(screen.queryByRole("button", { name: /Plano/ })).toBeNull();
    });

    it("hides the edit and sign-out buttons when their handlers are absent", () => {
        render(<ProfilePage user={{ name: "Ana" }} />);
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("calls onEdit from the edit button", () => {
        const onEdit = vi.fn();
        render(<ProfilePage user={{ name: "Ana" }} onEdit={onEdit} />);
        fireEvent.click(screen.getByRole("button", { name: "Editar perfil" }));
        expect(onEdit).toHaveBeenCalledTimes(1);
    });

    it("asks before signing out, and cancelling does not sign out", () => {
        const onSignOut = vi.fn();
        render(<ProfilePage user={{ name: "Ana" }} onSignOut={onSignOut} />);
        fireEvent.click(screen.getByRole("button", { name: "Sair" }));
        const dialog = screen.getByRole("dialog");
        expect(within(dialog).getByText("Sair da conta?")).toBeInTheDocument();
        fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
        expect(onSignOut).not.toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("signs out when the confirmation is accepted, then closes it", async () => {
        const onSignOut = vi.fn();
        render(<ProfilePage user={{ name: "Ana" }} onSignOut={onSignOut} />);
        fireEvent.click(screen.getByRole("button", { name: "Sair" }));
        fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sair" }));
        expect(onSignOut).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("locks the dialog while an async sign-out is pending and closes it when it resolves", async () => {
        const pending = deferred();
        render(<ProfilePage user={{ name: "Ana" }} onSignOut={() => pending.promise} />);
        fireEvent.click(screen.getByRole("button", { name: "Sair" }));
        const dialog = screen.getByRole("dialog");
        fireEvent.click(within(dialog).getByRole("button", { name: "Sair" }));
        await waitFor(() =>
            expect(within(dialog).getByRole("button", { name: "Cancelar" })).toBeDisabled(),
        );
        expect(within(dialog).getByRole("button", { name: "Sair" })).toHaveAttribute(
            "aria-busy",
            "true",
        );
        await act(async () => pending.resolve());
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("keeps the dialog open and unlocked when the sign-out rejects, so the user can retry", async () => {
        const pending = deferred();
        const rejection = new Error("network");
        const unhandled = vi.fn();
        process.on("unhandledRejection", unhandled);
        render(<ProfilePage user={{ name: "Ana" }} onSignOut={() => pending.promise} />);
        fireEvent.click(screen.getByRole("button", { name: "Sair" }));
        const dialog = screen.getByRole("dialog");
        fireEvent.click(within(dialog).getByRole("button", { name: "Sair" }));
        await act(async () => {
            pending.reject(rejection);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });
        await waitFor(() =>
            expect(within(dialog).getByRole("button", { name: "Cancelar" })).toBeEnabled(),
        );
        expect(screen.getByRole("dialog")).toBeInTheDocument();
        process.off("unhandledRejection", unhandled);
        expect(unhandled).toHaveBeenCalledWith(rejection, expect.anything());
    });

    it("signs out at once with confirmSignOut={false}, spinning the button while pending", async () => {
        const pending = deferred();
        const onSignOut = vi.fn(() => pending.promise);
        render(<ProfilePage user={{ name: "Ana" }} onSignOut={onSignOut} confirmSignOut={false} />);
        const button = screen.getByRole("button", { name: "Sair" });
        fireEvent.click(button);
        expect(onSignOut).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("dialog")).toBeNull();
        await waitFor(() => expect(button).toHaveAttribute("aria-busy", "true"));
        await act(async () => pending.resolve());
        await waitFor(() => expect(button).not.toHaveAttribute("aria-busy"));
    });

    it("uses the custom labels of the buttons and of the confirmation", () => {
        render(
            <ProfilePage
                user={{ name: "Ana" }}
                onEdit={vi.fn()}
                editLabel="Alterar dados"
                onSignOut={vi.fn()}
                signOutLabel="Encerrar sessão"
                signOutTitle="Encerrar?"
                signOutDescription="Até logo."
                signOutConfirmLabel="Sim, encerrar"
                signOutCancelLabel="Ficar"
            />,
        );
        expect(screen.getByRole("button", { name: "Alterar dados" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Encerrar sessão" }));
        const dialog = screen.getByRole("dialog");
        expect(within(dialog).getByText("Encerrar?")).toBeInTheDocument();
        expect(within(dialog).getByText("Até logo.")).toBeInTheDocument();
        expect(within(dialog).getByRole("button", { name: "Sim, encerrar" })).toBeInTheDocument();
        expect(within(dialog).getByRole("button", { name: "Ficar" })).toBeInTheDocument();
    });

    it("speaks English under an en provider", () => {
        render(
            <I18nProvider locale="en" messages={{}}>
                <ProfilePage user={{ name: "Ana" }} onEdit={vi.fn()} onSignOut={vi.fn()} />
            </I18nProvider>,
        );
        expect(screen.getByRole("button", { name: "Edit profile" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
        expect(within(screen.getByRole("dialog")).getByText("Sign out?")).toBeInTheDocument();
    });

    it("renders a div inside AppShell, so the document keeps one main", () => {
        render(
            <AppShell>
                <ProfilePage user={{ name: "Ana" }} />
            </AppShell>,
        );
        expect(screen.getAllByRole("main")).toHaveLength(1);
    });

    it("passes axe with photo-less avatar, sections, edit and sign-out", async () => {
        const { container } = render(
            <ProfilePage
                user={{ name: "Maria Silva", email: "maria@example.com" }}
                sections={SECTIONS}
                onEdit={vi.fn()}
                onSignOut={vi.fn()}
            />,
        );
        const violations = await findA11yViolations(container);
        expect(violations, formatA11yViolations(violations)).toEqual([]);
    });

    it("passes axe with the sign-out confirmation open, heading-order included since Modal titles with an h2 (#935)", async () => {
        render(<ProfilePage user={{ name: "Ana" }} onSignOut={vi.fn()} />);
        fireEvent.click(screen.getByRole("button", { name: "Sair" }));
        const violations = await findA11yViolations(document.body);
        expect(violations, formatA11yViolations(violations)).toEqual([]);
        expect(screen.getByRole("heading", { level: 1, name: "Ana" })).toBeInTheDocument();
        expect(screen.getByRole("dialog")).toContainElement(
            screen.getByRole("heading", { level: 2 }),
        );
    });
});
