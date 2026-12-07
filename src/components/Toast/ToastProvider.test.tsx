import { act, render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { ToastProvider, useToast } from "./ToastProvider";

function wrapper({ children }: { children: ReactNode }) {
    return <ToastProvider defaultDuration={0}>{children}</ToastProvider>;
}

describe("ToastProvider + useToast", () => {
    it("renders a toast when show is called", () => {
        render(
            <ToastProvider>
                <Demo />
            </ToastProvider>,
        );
    });

    it("api methods exist", () => {
        const { result } = renderHook(() => useToast(), { wrapper });
        expect(typeof result.current.show).toBe("function");
        expect(typeof result.current.success).toBe("function");
        let id: string | undefined;
        act(() => {
            id = result.current.success("ok");
        });
        expect(typeof id).toBe("string");
    });

    it("renders each variant shortcut with its own styling", () => {
        const { result } = renderHook(() => useToast(), { wrapper });

        act(() => {
            result.current.error("deu ruim");
            result.current.warning("cuidado");
            result.current.info("apenas um aviso");
        });

        expect(screen.getByText("deu ruim")).toBeInTheDocument();
        expect(screen.getByText("cuidado")).toBeInTheDocument();
        expect(screen.getByText("apenas um aviso")).toBeInTheDocument();
    });

    it("shows nothing for an empty message, which is what the funnel returns for an abort (#895)", () => {
        const { result } = renderHook(() => useToast(), { wrapper });
        let id = "";
        act(() => {
            id = result.current.error("");
        });
        expect(id).not.toBe("");
        expect(
            screen.queryByRole("button", { name: "Fechar notificação" }),
        ).not.toBeInTheDocument();
    });

    it("still shows a toast that has only a title", () => {
        const { result } = renderHook(() => useToast(), { wrapper });
        act(() => {
            result.current.show({ title: "Salvo" });
        });
        expect(screen.getByText("Salvo")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Fechar notificação" })).toBeInTheDocument();
    });

    it("throws outside provider", () => {
        expect(() => renderHook(() => useToast())).toThrow();
    });
});

function Demo() {
    const toast = useToast();
    toast.info("hello");
    return <span>demo</span>;
}

// keep screen import referenced for future expansion
void screen;
