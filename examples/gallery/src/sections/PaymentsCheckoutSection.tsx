import { useState, type ReactElement } from "react";
import {
    Alert,
    MercadoPagoCardForm,
    PixCheckout,
    SegmentedControl,
    describeCardCharge,
    type CardCharge,
    type CardTokenResult,
    type MercadoPagoConstructor,
    type PixCharge,
} from "tempest-react-sdk";
import { pixPayload } from "tempest-react-sdk/br";
import { Example } from "../Example";

type PixScenario = "pending" | "confirming" | "paid" | "expired";

const BR_CODE = pixPayload({
    key: "loja@tempest.dev",
    merchantName: "Loja Tempest",
    merchantCity: "São Paulo",
    amount: 109.64,
    txid: "ORDTST01",
});

/**
 * A charge in the shape the backend answers, for each state the screen has.
 *
 * `confirming` is a `pending` charge whose deadline already passed: the state
 * the screen shows while waiting for the backend to say "expired", which is
 * the one a reader is least likely to have seen.
 */
function scenarioCharge(scenario: PixScenario, now: number): PixCharge {
    const base: PixCharge = {
        provider: "mercado_pago",
        provider_charge_id: "ORDTST01",
        reference: "order-1042",
        amount_cents: 10964,
        currency: "BRL",
        status: "pending",
        provider_status: "action_required",
        br_code: BR_CODE,
        qr_code_base64: null,
        qr_code_image_url: null,
        end_to_end_id: null,
        expires_at: new Date(now + 15 * 60_000).toISOString(),
        paid_at: null,
    };
    if (scenario === "confirming")
        return { ...base, expires_at: new Date(now - 1000).toISOString() };
    if (scenario === "paid") return { ...base, status: "paid", provider_status: "processed" };
    if (scenario === "expired") return { ...base, status: "expired", provider_status: "canceled" };
    return base;
}

function PixDemo(): ReactElement {
    const [scenario, setScenario] = useState<PixScenario>("pending");
    const [now] = useState(() => Date.now());
    return (
        <div
            style={{
                display: "grid",
                gap: 16,
                justifyItems: "center",
                gridTemplateColumns: "minmax(0, 1fr)",
                width: "100%",
                minWidth: 0,
            }}
        >
            <SegmentedControl<PixScenario>
                aria-label="Estado da cobrança"
                value={scenario}
                onChange={setScenario}
                options={[
                    { value: "pending", label: "Pendente" },
                    { value: "confirming", label: "Vencido" },
                    { value: "paid", label: "Pago" },
                    { value: "expired", label: "Expirado" },
                ]}
            />
            <PixCheckout charge={scenarioCharge(scenario, now)} />
        </div>
    );
}

/**
 * A stand-in for MercadoPago.js that mounts **nothing** in the three
 * containers, quotes a sandbox Visa at once and can flag the card number as
 * invalid. The empty boxes are the point: the real fields are Mercado Pago's
 * iframes, and drawing inputs here would show the one thing the form exists to
 * avoid.
 */
function demoLoader(invalidNumber: boolean): () => Promise<MercadoPagoConstructor> {
    class DemoMercadoPago {
        fields = {
            create: (type: string) => ({
                mount: () => undefined,
                unmount: () => undefined,
                on: (event: string, listener: (payload: unknown) => void) => {
                    if (type === "cardNumber" && event === "binChange")
                        setTimeout(() => listener({ bin: "42356477" }), 0);
                    if (type === "cardNumber" && event === "validityChange" && invalidNumber)
                        setTimeout(
                            () =>
                                listener({
                                    field: "cardNumber",
                                    errorMessages: [{ cause: "invalid_value", message: "" }],
                                }),
                            0,
                        );
                },
            }),
            createCardToken: () =>
                Promise.resolve({ id: "demo-token", first_six_digits: "423564" }),
        };
        getInstallments = () =>
            Promise.resolve([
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
            ]);
    }
    return () => Promise.resolve(DemoMercadoPago as unknown as MercadoPagoConstructor);
}

type CardScenario = "ready" | "invalid";

function CardFormDemo(): ReactElement {
    const [scenario, setScenario] = useState<CardScenario>("ready");
    const [result, setResult] = useState<CardTokenResult | null>(null);
    return (
        <div style={{ display: "grid", gap: 16, width: "100%", minWidth: 0 }}>
            <SegmentedControl<CardScenario>
                aria-label="Estado dos campos"
                value={scenario}
                onChange={(next) => {
                    setScenario(next);
                    setResult(null);
                }}
                options={[
                    { value: "ready", label: "Cotado" },
                    { value: "invalid", label: "Número inválido" },
                ]}
            />
            <MercadoPagoCardForm
                key={scenario}
                publicKey={`TEST-demo-${scenario}`}
                amountCents={10964}
                load={demoLoader(scenario === "invalid")}
                onToken={setResult}
            />
            {result !== null && (
                <Alert
                    variant="success"
                    title="onToken recebeu"
                    description={JSON.stringify(result)}
                />
            )}
        </div>
    );
}

const CARD_RESULTS: Pick<CardCharge, "status" | "status_detail">[] = [
    { status: "paid", status_detail: "accredited" },
    { status: "authorized", status_detail: "waiting_capture" },
    { status: "failed", status_detail: "rejected_by_issuer" },
    { status: "failed", status_detail: "bad_filled_card_data" },
];

function CardOutcomes(): ReactElement {
    return (
        <div style={{ display: "grid", gap: 12 }}>
            {CARD_RESULTS.map((charge) => {
                const outcome = describeCardCharge(charge);
                return (
                    <Alert
                        key={`${charge.status}-${charge.status_detail ?? ""}`}
                        variant={outcome.tone}
                        title={`${outcome.title} · ${charge.status_detail ?? ""}`}
                        description={outcome.message}
                    />
                );
            })}
        </div>
    );
}

/**
 * The checkout half of `tempest-fastapi-sdk`'s payments: the Pix screen in each
 * state, and the card outcomes the backend can return.
 *
 * The card form is rendered with a stand-in MercadoPago.js that leaves the three
 * Secure Field boxes empty: the real fields are Mercado Pago's iframes and need
 * a real Public Key, and a fake that drew plain inputs in their place would show
 * exactly what the form exists to prevent.
 */
export function PaymentsCheckoutSection(): ReactElement {
    return (
        <section className="gallery-section" id="payments-checkout">
            <h3>Checkout (Pix e cartão · Mercado Pago)</h3>
            <Example
                id="payments-pix-checkout"
                title="PixCheckout — a tela que o backend controla"
                note="QR desenhado localmente do br_code, copia-e-cola e contagem regressiva. Com o prazo vencido e o backend ainda em pending, a tela diz que está confirmando, não que expirou."
                code={`import { PixCheckout, usePixCharge } from "tempest-react-sdk";

const { charge } = usePixCharge(created, {
  refresh: (signal) => api.get(\`/api/pix/\${created.provider_charge_id}\`, { signal }),
});

<PixCheckout charge={charge} />`}
            >
                <PixDemo />
            </Example>
            <Example
                id="payments-card-form"
                title="MercadoPagoCardForm — o formulário de cartão pronto"
                note="As três caixas são os Secure Fields: aqui ficam vazias, porque são iframes do Mercado Pago e precisam de Public Key real. Parcelas pelo BIN com o texto do provedor; o erro de cada campo vem do validityChange."
                code={`import { MercadoPagoCardForm } from "tempest-react-sdk";

<MercadoPagoCardForm
  publicKey={import.meta.env.VITE_MP_PUBLIC_KEY}
  amountCents={10964}
  onToken={({ token, payment_method_id, installments }) =>
    api.post("/api/card-charges", { card_token: token, payment_method_id, installments })
  }
/>`}
            >
                <CardFormDemo />
            </Example>
            <Example
                id="payments-card-outcome"
                title="describeCardCharge — recusa é resposta"
                note="O status decide, o status_detail refina a frase. waiting_capture é autorizado (reservado), nunca pago."
                code={`import { Alert, describeCardCharge, useMercadoPagoCard } from "tempest-react-sdk";

const card = useMercadoPagoCard({
  publicKey: import.meta.env.VITE_MP_PUBLIC_KEY,
  amountCents: 10964,
  containers: { cardNumber: "mp-number", expirationDate: "mp-expiry", securityCode: "mp-cvv" },
});
const { token, payment_method_id, installments } = await card.tokenize({ cardholderName: "APRO", installments: 1 });

const outcome = describeCardCharge(chargeFromBackend);
<Alert variant={outcome.tone} title={outcome.title} description={outcome.message} />`}
            >
                <CardOutcomes />
            </Example>
        </section>
    );
}
