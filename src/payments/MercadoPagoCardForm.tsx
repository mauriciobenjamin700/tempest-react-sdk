/**
 * @tempest-limits props-count function-lines — `publicKey`/`amountCents` are the
 * charge, `onToken`/`onError` the two intents, `documentTypes` the payer kinds
 * the store accepts, `labels`/`locale` the copy, `disabled` the outer lock and
 * `load` the test seam the hook already has. The body is one form whose every
 * field reads the same submit state; split, the "show errors after the first
 * submit" rule would live in five places.
 */
import { useEffect, useId, useState } from "react";
import type { FormEvent, FormHTMLAttributes } from "react";

import { Alert } from "@/components/Alert";
import { Button } from "@/components/Button";
import { Input } from "@/components/Input";
import { Select } from "@/components/Select";
import { useLatestRef } from "@/hooks/use-latest-ref";
import { CNPJInput, CPFInput } from "@/forms/masked-inputs";
import { unmask, validateCNPJ, validateCPF } from "@/forms/br-validators";
import { useTempestStrings } from "@/i18n/use-tempest-text";
import type { TempestLocale } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";

import type {
    MercadoPagoConstructor,
    MercadoPagoFieldOptions,
    MercadoPagoFieldType,
} from "./mercado-pago";
import { useMercadoPagoCard } from "./use-mercado-pago-card";
import type { CardTokenResult } from "./use-mercado-pago-card";
import styles from "./MercadoPagoCardForm.module.css";

/** Payer document kinds the form can ask for. */
export type CardHolderDocumentType = "CPF" | "CNPJ";

/** Every sentence the form renders, so an app can translate or reword them. */
export interface MercadoPagoCardFormLabels {
    cardNumber: string;
    cardNumberPlaceholder: string;
    cardNumberInvalid: string;
    expirationDate: string;
    expirationDatePlaceholder: string;
    expirationDateInvalid: string;
    securityCode: string;
    securityCodePlaceholder: string;
    securityCodeInvalid: string;
    cardholderName: string;
    cardholderNameRequired: string;
    documentType: string;
    documentNumber: string;
    documentInvalid: string;
    installments: string;
    installmentsWaiting: string;
    installmentsLoading: string;
    installmentsFailed: string;
    submit: string;
    loading: string;
    loadFailed: string;
    submitFailed: string;
}

const STRINGS: Readonly<Record<TempestLocale, MercadoPagoCardFormLabels>> = {
    "pt-BR": {
        cardNumber: "Número do cartão",
        cardNumberPlaceholder: "0000 0000 0000 0000",
        cardNumberInvalid: "Confira o número do cartão.",
        expirationDate: "Validade",
        expirationDatePlaceholder: "MM/AA",
        expirationDateInvalid: "Confira a validade.",
        securityCode: "CVV",
        securityCodePlaceholder: "123",
        securityCodeInvalid: "Confira o código de segurança.",
        cardholderName: "Nome impresso no cartão",
        cardholderNameRequired: "Informe o nome impresso no cartão.",
        documentType: "Documento",
        documentNumber: "Número do documento",
        documentInvalid: "Documento inválido.",
        installments: "Parcelas",
        installmentsWaiting: "Digite o número do cartão",
        installmentsLoading: "Calculando parcelas…",
        installmentsFailed: "Não foi possível consultar as parcelas deste cartão.",
        submit: "Pagar",
        loading: "Carregando o formulário seguro…",
        loadFailed: "Não foi possível carregar o formulário de cartão. Tente de novo.",
        submitFailed: "Não foi possível processar o cartão. Confira os dados e tente de novo.",
    },
    en: {
        cardNumber: "Card number",
        cardNumberPlaceholder: "0000 0000 0000 0000",
        cardNumberInvalid: "Check the card number.",
        expirationDate: "Expiry",
        expirationDatePlaceholder: "MM/YY",
        expirationDateInvalid: "Check the expiry date.",
        securityCode: "CVV",
        securityCodePlaceholder: "123",
        securityCodeInvalid: "Check the security code.",
        cardholderName: "Name on card",
        cardholderNameRequired: "Enter the name on the card.",
        documentType: "Document",
        documentNumber: "Document number",
        documentInvalid: "Invalid document.",
        installments: "Installments",
        installmentsWaiting: "Type the card number",
        installmentsLoading: "Quoting installments…",
        installmentsFailed: "Could not look up installments for this card.",
        submit: "Pay",
        loading: "Loading the secure form…",
        loadFailed: "Could not load the card form. Try again.",
        submitFailed: "Could not process the card. Check the details and try again.",
    },
};

const MERCADO_PAGO_LOCALE: Readonly<Record<TempestLocale, string>> = {
    "pt-BR": "pt-BR",
    en: "en-US",
};

const DOCUMENT_TYPES: readonly CardHolderDocumentType[] = ["CPF", "CNPJ"];

const DOCUMENT_VALIDATORS: Readonly<Record<CardHolderDocumentType, (value: string) => boolean>> = {
    CPF: validateCPF,
    CNPJ: validateCNPJ,
};

export interface MercadoPagoCardFormProps extends Omit<
    FormHTMLAttributes<HTMLFormElement>,
    "onSubmit" | "onError" | "children"
> {
    /** The application's Public Key — never the access token. */
    publicKey: string;
    /** The price in cents, used to quote installments. */
    amountCents: number;
    /**
     * Receives `{ token, payment_method_id, installments }` — the whole card
     * output. Send it to the backend here; a rejection shows `submitFailed`.
     */
    onToken: (result: CardTokenResult) => void | Promise<void>;
    /** Called with the error behind `loadFailed` or `submitFailed`, for logging. */
    onError?: (error: Error) => void;
    /**
     * Document kinds the payer can pick; the first is the default. Default
     * `["CPF", "CNPJ"]`. An empty list falls back to CPF.
     */
    documentTypes?: readonly CardHolderDocumentType[];
    /** Disables every control and the submit, e.g. while the app creates the order. */
    disabled?: boolean;
    /** Language of the built-in text and of MercadoPago.js. Default: the active provider's, else pt-BR. */
    locale?: TempestLocale;
    /** Overrides any built-in sentence. */
    labels?: Partial<MercadoPagoCardFormLabels>;
    /** Loads the MercadoPago constructor. Default `loadMercadoPago`; tests pass a fake. */
    load?: () => Promise<MercadoPagoConstructor>;
}

/**
 * Element id safe for `document.getElementById`, from React's `useId` (whose
 * colons would also break a `#id` selector if MercadoPago.js ever switched).
 */
function containerId(base: string, field: string): string {
    return `mp-${base.replace(/[^A-Za-z0-9_-]/g, "")}-${field}`;
}

/**
 * Inline style for one Secure Field iframe, read from its container once it is
 * in the DOM: the iframe is a separate document, so the theme's colour, size and
 * font do not reach the typed digits unless they are passed in.
 */
function iframeStyle(id: string): Record<string, string> {
    const element = document.getElementById(id);
    if (element === null) return {};
    const computed = getComputedStyle(element);
    const entries: [string, string][] = [
        ["color", computed.color],
        ["fontSize", computed.fontSize],
        ["fontFamily", computed.fontFamily],
        ["placeholderColor", computed.getPropertyValue("--tempest-text-subtle").trim()],
    ];
    return Object.fromEntries(entries.filter(([, value]) => value !== ""));
}

/**
 * A ready-made card form on Mercado Pago's **Secure Fields**: number, expiry and
 * CVV iframes, name on card, CPF/CNPJ, installments quoted by BIN, and a submit
 * that hands the app `{ token, payment_method_id, installments }`.
 *
 * Built on {@link useMercadoPagoCard}, so the card number, expiry and CVV are
 * typed into Mercado Pago's iframes and never exist in this page — not in the
 * DOM, React state, a callback or a log. What the form keeps in state is what
 * the payer types into its own inputs (name and document), which is not card
 * data. `onToken` is the only way anything leaves it.
 *
 * Each Secure Field shows its own error from the `validityChange` event
 * (`fieldErrors`), under the field and as soon as Mercado Pago reports it. The
 * name and document are checked on submit — the document with the CPF/CNPJ
 * check digits, so a typo fails here and not as an opaque `400` from the
 * provider. Installments are the provider's own `recommended_message` (interest
 * starts at 2x), and the first option is selected when a new card is quoted.
 *
 * The iframe text takes the container's computed colour, size and font when the
 * fields are created; a theme switched afterwards keeps the previous colour
 * until the form remounts.
 *
 * @example
 * <MercadoPagoCardForm
 *   publicKey={import.meta.env.VITE_MP_PUBLIC_KEY}
 *   amountCents={10964}
 *   onToken={({ token, payment_method_id, installments }) =>
 *     api.post("/card-charges", { card_token: token, payment_method_id, installments })
 *   }
 * />
 */
export function MercadoPagoCardForm({
    publicKey,
    amountCents,
    onToken,
    onError,
    documentTypes = DOCUMENT_TYPES,
    disabled = false,
    locale: localeProp,
    labels,
    load,
    className,
    noValidate = true,
    ...rest
}: MercadoPagoCardFormProps) {
    const { locale, strings } = useTempestStrings(
        localeProp,
        STRINGS,
        "tempest.mercadoPagoCardForm",
    );
    const text: MercadoPagoCardFormLabels = { ...strings, ...labels };
    const base = useId();
    const ids: Record<MercadoPagoFieldType, string> = {
        cardNumber: containerId(base, "number"),
        expirationDate: containerId(base, "expiry"),
        securityCode: containerId(base, "cvv"),
    };
    const placeholders: Record<MercadoPagoFieldType, string> = {
        cardNumber: text.cardNumberPlaceholder,
        expirationDate: text.expirationDatePlaceholder,
        securityCode: text.securityCodePlaceholder,
    };
    const card = useMercadoPagoCard({
        publicKey,
        amountCents,
        containers: ids,
        locale: MERCADO_PAGO_LOCALE[locale],
        fieldOptions: (type): MercadoPagoFieldOptions => ({
            placeholder: placeholders[type],
            style: iframeStyle(ids[type]),
        }),
        ...(load === undefined ? {} : { load }),
    });
    const onErrorRef = useLatestRef(onError);
    useEffect(() => {
        if (card.error !== null) onErrorRef.current?.(card.error);
    }, [card.error, onErrorRef]);
    const kinds = documentTypes;
    const [holder, setHolder] = useState("");
    const [documentType, setDocumentType] = useState<CardHolderDocumentType>(kinds[0] ?? "CPF");
    const [documentNumber, setDocumentNumber] = useState("");
    const [picked, setPicked] = useState<number | null>(null);
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [failed, setFailed] = useState(false);

    const options = card.installmentOptions;
    const installments = options.some((option) => option.installments === picked)
        ? picked
        : (options[0]?.installments ?? null);
    const activeType = kinds.includes(documentType) ? documentType : (kinds[0] ?? "CPF");
    const holderError = attempted && holder.trim() === "" ? text.cardholderNameRequired : undefined;
    const documentError =
        attempted && !DOCUMENT_VALIDATORS[activeType](documentNumber)
            ? text.documentInvalid
            : undefined;
    const fieldInvalid: Record<MercadoPagoFieldType, string> = {
        cardNumber: text.cardNumberInvalid,
        expirationDate: text.expirationDateInvalid,
        securityCode: text.securityCodeInvalid,
    };
    const locked = disabled || submitting;
    const ready = card.status === "ready";
    const DocumentInput = activeType === "CNPJ" ? CNPJInput : CPFInput;

    async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
        event.preventDefault();
        if (locked || !ready) return;
        setAttempted(true);
        setFailed(false);
        const fieldsInvalid = Object.values(card.fieldErrors).some((issues) => issues.length > 0);
        if (
            holder.trim() === "" ||
            !DOCUMENT_VALIDATORS[activeType](documentNumber) ||
            fieldsInvalid ||
            installments === null
        )
            return;
        setSubmitting(true);
        try {
            const result = await card.tokenize({
                cardholderName: holder.trim(),
                installments,
                identificationType: activeType,
                identificationNumber: unmask(documentNumber),
            });
            await onToken(result);
        } catch (reason: unknown) {
            setFailed(true);
            onError?.(reason instanceof Error ? reason : new Error(String(reason)));
        } finally {
            setSubmitting(false);
        }
    }

    function secureField(type: MercadoPagoFieldType, label: string, area?: string) {
        const issue = card.fieldErrors[type].length > 0 ? fieldInvalid[type] : undefined;
        const labelId = `${ids[type]}-label`;
        const errorId = `${ids[type]}-error`;
        return (
            <div className={cn(styles.field, area)}>
                <span id={labelId} className={styles.label}>
                    {label}
                </span>
                <div
                    id={ids[type]}
                    role="group"
                    aria-labelledby={labelId}
                    aria-describedby={issue === undefined ? undefined : errorId}
                    aria-invalid={issue === undefined ? undefined : true}
                    className={styles.secure}
                    data-invalid={issue === undefined ? undefined : ""}
                    data-testid={`mp-card-${type}`}
                />
                {issue !== undefined && (
                    <span id={errorId} className={styles.error}>
                        {issue}
                    </span>
                )}
            </div>
        );
    }

    const installmentsPlaceholder = card.installmentsLoading
        ? text.installmentsLoading
        : text.installmentsWaiting;

    return (
        <form
            className={cn(styles.form, className)}
            data-status={card.status}
            aria-busy={card.status === "loading" || submitting || undefined}
            noValidate={noValidate}
            onSubmit={(event) => void submit(event)}
            {...rest}
        >
            {card.status === "error" && (
                <Alert variant="danger" title={text.loadFailed} className={styles.full} />
            )}
            {card.status === "loading" && (
                <p className={cn(styles.status, styles.full)} role="status">
                    {text.loading}
                </p>
            )}
            {secureField("cardNumber", text.cardNumber, styles.full)}
            {secureField("expirationDate", text.expirationDate)}
            {secureField("securityCode", text.securityCode)}
            <Input
                wrapperClassName={styles.full}
                label={text.cardholderName}
                autoComplete="cc-name"
                value={holder}
                onChange={(event) => setHolder(event.target.value)}
                error={holderError}
                disabled={locked}
                required
            />
            <div className={cn(styles.document, kinds.length > 1 && styles.withPicker)}>
                {kinds.length > 1 && (
                    <Select
                        label={text.documentType}
                        value={activeType}
                        onChange={(event) => {
                            setDocumentType(event.target.value as CardHolderDocumentType);
                            setDocumentNumber("");
                        }}
                        options={kinds.map((kind) => ({ value: kind, label: kind }))}
                        disabled={locked}
                    />
                )}
                <DocumentInput
                    label={kinds.length > 1 ? text.documentNumber : activeType}
                    value={documentNumber}
                    onChange={setDocumentNumber}
                    error={documentError}
                    disabled={locked}
                    required
                />
            </div>
            <Select
                wrapperClassName={styles.full}
                label={text.installments}
                value={installments ?? ""}
                onChange={(event) => setPicked(Number(event.target.value))}
                placeholder={installmentsPlaceholder}
                options={options.map((option) => ({
                    value: option.installments,
                    label: option.recommendedMessage,
                }))}
                error={card.installmentsError === null ? undefined : text.installmentsFailed}
                disabled={locked || options.length === 0}
            />
            {failed && <Alert variant="danger" title={text.submitFailed} className={styles.full} />}
            <Button
                type="submit"
                className={styles.full}
                loading={submitting}
                disabled={disabled || !ready || installments === null}
                fullWidth
            >
                {text.submit}
            </Button>
        </form>
    );
}
