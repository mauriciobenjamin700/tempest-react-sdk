import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { findA11yViolations, formatA11yViolations } from "../../test/a11y";

import type {
    MercadoPagoCardToken,
    MercadoPagoCardTokenData,
    MercadoPagoConstructor,
    MercadoPagoFieldOptions,
    MercadoPagoFieldType,
    MercadoPagoInstallmentsEntry,
} from "./mercado-pago";
import { MercadoPagoCardForm } from "./MercadoPagoCardForm";
import type { MercadoPagoCardFormProps } from "./MercadoPagoCardForm";

const VISA: MercadoPagoInstallmentsEntry[] = [
    {
        payment_method_id: "visa",
        payer_costs: [
            {
                installments: 1,
                installment_rate: 0,
                installment_amount: 109.64,
                total_amount: 109.64,
                recommended_message: "1 parcela de R$ 109,64 (R$ 109,64)",
            },
            {
                installments: 2,
                installment_rate: 4.35,
                installment_amount: 57.2,
                total_amount: 114.4,
                recommended_message: "2 parcelas de R$ 57,20 (R$ 114,40)",
            },
        ],
    },
];

const VALID_CPF = "529.982.247-25";
const VALID_CNPJ = "11.222.333/0001-81";

interface Fake {
    load: () => Promise<MercadoPagoConstructor>;
    locales: (string | undefined)[];
    mounted: Map<MercadoPagoFieldType, string>;
    created: Map<MercadoPagoFieldType, MercadoPagoFieldOptions | undefined>;
    listeners: Map<string, (payload: unknown) => void>;
    tokenCalls: MercadoPagoCardTokenData[];
}

function fake(
    token: () => Promise<MercadoPagoCardToken> = () => Promise.resolve({ id: "tok-1" }),
): Fake {
    const state: Fake = {
        load: () => Promise.resolve(FakeMercadoPago as unknown as MercadoPagoConstructor),
        locales: [],
        mounted: new Map(),
        created: new Map(),
        listeners: new Map(),
        tokenCalls: [],
    };
    class FakeMercadoPago {
        constructor(_publicKey: string, options?: { locale?: string }) {
            state.locales.push(options?.locale);
        }
        fields = {
            create: (type: MercadoPagoFieldType, options?: MercadoPagoFieldOptions) => {
                state.created.set(type, options);
                return {
                    mount: (id: string) => {
                        if (document.getElementById(id) === null)
                            throw new Error(`container ${id} missing`);
                        state.mounted.set(type, id);
                    },
                    unmount: () => undefined,
                    on: (event: string, listener: (payload: unknown) => void) => {
                        state.listeners.set(`${type}:${event}`, listener);
                    },
                };
            },
            createCardToken: (data: MercadoPagoCardTokenData) => {
                state.tokenCalls.push(data);
                return token();
            },
        };
        getInstallments = () => Promise.resolve(VISA);
    }
    return state;
}

function emit(f: Fake, key: string, payload: unknown): void {
    act(() => f.listeners.get(key)?.(payload));
}

function setup(f: Fake, props: Partial<MercadoPagoCardFormProps> = {}) {
    const onToken = vi.fn<MercadoPagoCardFormProps["onToken"]>();
    const onError = vi.fn<(error: Error) => void>();
    const view = render(
        <MercadoPagoCardForm
            publicKey="TEST-key"
            amountCents={10964}
            onToken={onToken}
            onError={onError}
            load={f.load}
            {...props}
        />,
    );
    return { ...view, onToken, onError };
}

async function ready(f: Fake): Promise<void> {
    await waitFor(() => expect(f.mounted.size).toBe(3));
    emit(f, "cardNumber:binChange", { bin: "42356477" });
    await screen.findByRole("option", { name: "2 parcelas de R$ 57,20 (R$ 114,40)" });
}

function fillPayer(name: string, document: string): void {
    fireEvent.change(screen.getByLabelText(/Nome impresso no cartão/), {
        target: { value: name },
    });
    fireEvent.change(screen.getByLabelText(/Número do documento/), {
        target: { value: document },
    });
}

describe("MercadoPagoCardForm", () => {
    it("mounts the three Secure Fields into its own labelled containers, styled from the theme", async () => {
        const f = fake();
        setup(f);
        await waitFor(() => expect(f.mounted.size).toBe(3));
        for (const type of ["cardNumber", "expirationDate", "securityCode"] as const) {
            const container = screen.getByTestId(`mp-card-${type}`);
            expect(f.mounted.get(type)).toBe(container.id);
            expect(container.id).toMatch(/^mp-[A-Za-z0-9_-]+$/);
        }
        expect(screen.getByRole("group", { name: "Número do cartão" })).toBeInTheDocument();
        expect(screen.getByRole("group", { name: "Validade" })).toBeInTheDocument();
        expect(screen.getByRole("group", { name: "CVV" })).toBeInTheDocument();
        expect(f.created.get("expirationDate")?.placeholder).toBe("MM/AA");
        expect(f.created.get("cardNumber")?.style).toEqual(
            expect.objectContaining({ color: expect.any(String) }),
        );
        expect(f.locales).toEqual(["pt-BR"]);
        expect(document.querySelector('input[autocomplete="cc-number"]')).toBeNull();
    });

    it("hands onToken exactly the token, brand and the installments picked — with the document unmasked", async () => {
        const f = fake();
        const { onToken } = setup(f);
        await ready(f);
        const installments = screen.getByLabelText("Parcelas");
        expect(installments).toHaveValue("1");
        fireEvent.change(installments, { target: { value: "2" } });
        fillPayer("  APRO ", VALID_CPF);
        fireEvent.click(screen.getByRole("button", { name: "Pagar" }));
        await waitFor(() => expect(onToken).toHaveBeenCalledTimes(1));
        expect(onToken).toHaveBeenCalledWith({
            token: "tok-1",
            payment_method_id: "visa",
            installments: 2,
        });
        expect(f.tokenCalls).toEqual([
            {
                cardholderName: "APRO",
                identificationType: "CPF",
                identificationNumber: "52998224725",
            },
        ]);
    });

    it("shows each Secure Field's validityChange error under that field and refuses to tokenize while one is open", async () => {
        const f = fake();
        const { onToken } = setup(f);
        await ready(f);
        emit(f, "cardNumber:validityChange", {
            field: "cardNumber",
            errorMessages: [{ cause: "invalid_value", message: "invalid" }],
        });
        const number = screen.getByRole("group", { name: "Número do cartão" });
        expect(number).toHaveAttribute("aria-invalid", "true");
        expect(number).toHaveAccessibleDescription("Confira o número do cartão.");
        expect(screen.getByRole("group", { name: "CVV" })).not.toHaveAttribute("aria-invalid");
        fillPayer("APRO", VALID_CPF);
        fireEvent.click(screen.getByRole("button", { name: "Pagar" }));
        await act(async () => undefined);
        expect(f.tokenCalls).toEqual([]);
        expect(onToken).not.toHaveBeenCalled();
        emit(f, "cardNumber:validityChange", { field: "cardNumber", errorMessages: [] });
        expect(screen.queryByText("Confira o número do cartão.")).toBeNull();
    });

    it("checks the name and the CPF check digits on submit instead of sending a typo to Mercado Pago", async () => {
        const f = fake();
        setup(f);
        await ready(f);
        fillPayer(" ", "111.111.111-11");
        fireEvent.click(screen.getByRole("button", { name: "Pagar" }));
        expect(await screen.findByText("Informe o nome impresso no cartão.")).toBeInTheDocument();
        expect(screen.getByText("Documento inválido.")).toBeInTheDocument();
        expect(f.tokenCalls).toEqual([]);
    });

    it("switches the document to a masked CNPJ and tokenizes with it", async () => {
        const f = fake();
        const { onToken } = setup(f);
        await ready(f);
        fireEvent.change(screen.getByLabelText("Documento"), { target: { value: "CNPJ" } });
        fillPayer("EMPRESA", "11222333000181");
        expect(screen.getByLabelText(/Número do documento/)).toHaveValue(VALID_CNPJ);
        fireEvent.click(screen.getByRole("button", { name: "Pagar" }));
        await waitFor(() => expect(onToken).toHaveBeenCalledTimes(1));
        expect(f.tokenCalls[0]).toEqual({
            cardholderName: "EMPRESA",
            identificationType: "CNPJ",
            identificationNumber: "11222333000181",
        });
    });

    it("asks for a single document kind without a picker when the store accepts only one", async () => {
        const f = fake();
        setup(f, { documentTypes: ["CNPJ"] });
        await waitFor(() => expect(f.mounted.size).toBe(3));
        expect(screen.queryByLabelText("Documento")).toBeNull();
        expect(screen.getByLabelText(/CNPJ/)).toBeInTheDocument();
    });

    it("keeps the submit disabled until the card is quoted", async () => {
        const f = fake();
        setup(f);
        expect(screen.getByRole("button", { name: "Pagar" })).toBeDisabled();
        await waitFor(() => expect(f.mounted.size).toBe(3));
        expect(screen.getByRole("button", { name: "Pagar" })).toBeDisabled();
        expect(screen.getByLabelText("Parcelas")).toBeDisabled();
        await ready(f);
        expect(screen.getByRole("button", { name: "Pagar" })).toBeEnabled();
    });

    it("shows submitFailed and reports the error when tokenizing fails, and lets the payer retry", async () => {
        let fail = true;
        const f = fake(() =>
            fail ? Promise.reject([{ message: "bad cvv" }]) : Promise.resolve({ id: "tok-2" }),
        );
        const { onToken, onError } = setup(f);
        await ready(f);
        fillPayer("APRO", VALID_CPF);
        fireEvent.click(screen.getByRole("button", { name: "Pagar" }));
        expect(
            await screen.findByText(
                "Não foi possível processar o cartão. Confira os dados e tente de novo.",
            ),
        ).toBeInTheDocument();
        expect(onError).toHaveBeenCalledWith(new Error("bad cvv"));
        fail = false;
        fireEvent.click(screen.getByRole("button", { name: "Pagar" }));
        await waitFor(() => expect(onToken).toHaveBeenCalledTimes(1));
        expect(screen.queryByText(/Não foi possível processar/)).toBeNull();
    });

    it("shows submitFailed when the app's onToken rejects", async () => {
        const f = fake();
        const { onToken, onError } = setup(f);
        onToken.mockRejectedValueOnce("charge refused");
        await ready(f);
        fillPayer("APRO", VALID_CPF);
        fireEvent.click(screen.getByRole("button", { name: "Pagar" }));
        expect(await screen.findByText(/Não foi possível processar o cartão/)).toBeInTheDocument();
        expect(onError).toHaveBeenCalledWith(new Error("charge refused"));
    });

    it("shows loadFailed and reports it when MercadoPago.js does not load", async () => {
        const onError = vi.fn<(error: Error) => void>();
        render(
            <MercadoPagoCardForm
                publicKey="TEST-key"
                amountCents={100}
                onToken={() => undefined}
                onError={onError}
                load={() => Promise.reject(new Error("blocked by CSP"))}
            />,
        );
        expect(
            await screen.findByText(
                "Não foi possível carregar o formulário de cartão. Tente de novo.",
            ),
        ).toBeInTheDocument();
        expect(onError).toHaveBeenCalledWith(new Error("blocked by CSP"));
    });

    it("speaks English with locale='en' and asks MercadoPago.js for en-US; labels win over both", async () => {
        const f = fake();
        setup(f, { locale: "en", labels: { submit: "Pay now" } });
        await waitFor(() => expect(f.mounted.size).toBe(3));
        expect(f.locales).toEqual(["en-US"]);
        expect(screen.getByRole("group", { name: "Card number" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Pay now" })).toBeInTheDocument();
    });

    it("disables every control while the app says so", async () => {
        const f = fake();
        setup(f, { disabled: true });
        await ready(f);
        expect(screen.getByLabelText(/Nome impresso no cartão/)).toBeDisabled();
        expect(screen.getByRole("button", { name: "Pagar" })).toBeDisabled();
    });

    it("has no axe violations once quoted", async () => {
        const f = fake();
        const { baseElement } = setup(f);
        await ready(f);
        expect(formatA11yViolations(await findA11yViolations(baseElement))).toBe("");
    });

    it("ignores a submit before the fields are ready", async () => {
        const f = fake();
        const { container } = setup(f);
        const form = container.querySelector("form");
        expect(form).not.toBeNull();
        fireEvent.submit(form as HTMLFormElement);
        await waitFor(() => expect(f.mounted.size).toBe(3));
        expect(screen.queryByText("Informe o nome impresso no cartão.")).toBeNull();
        expect(f.tokenCalls).toEqual([]);
    });

    it("says installments could not be quoted when the lookup fails", async () => {
        const f = fake();
        class Failing {
            fields = {
                create: () => ({
                    mount: () => undefined,
                    unmount: () => undefined,
                    on: (event: string, listener: (payload: unknown) => void) =>
                        f.listeners.set(event, listener),
                }),
                createCardToken: () => Promise.resolve({ id: "x" }),
            };
            getInstallments = () => Promise.reject(new Error("timeout"));
        }
        render(
            <MercadoPagoCardForm
                publicKey="TEST-key"
                amountCents={100}
                onToken={() => undefined}
                load={() => Promise.resolve(Failing as unknown as MercadoPagoConstructor)}
            />,
        );
        await waitFor(() => expect(f.listeners.has("binChange")).toBe(true));
        emit(f, "binChange", { bin: "42356477" });
        expect(
            await screen.findByText("Não foi possível consultar as parcelas deste cartão."),
        ).toBeInTheDocument();
    });

    it("falls back to the first allowed kind when documentTypes stops offering the chosen one", async () => {
        const f = fake();
        const { rerender } = setup(f);
        await waitFor(() => expect(f.mounted.size).toBe(3));
        fireEvent.change(screen.getByLabelText("Documento"), { target: { value: "CNPJ" } });
        rerender(
            <MercadoPagoCardForm
                publicKey="TEST-key"
                amountCents={10964}
                onToken={() => undefined}
                load={f.load}
                documentTypes={["CPF"]}
            />,
        );
        expect(screen.getByLabelText(/CPF/)).toBeInTheDocument();
        rerender(
            <MercadoPagoCardForm
                publicKey="TEST-key"
                amountCents={10964}
                onToken={() => undefined}
                load={f.load}
                documentTypes={[]}
            />,
        );
        expect(screen.getByLabelText(/CPF/)).toBeInTheDocument();
    });
});
