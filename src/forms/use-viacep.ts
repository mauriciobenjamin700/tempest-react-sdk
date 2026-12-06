import { useCallback, useEffect, useRef, useState } from "react";

import { VIACEP_MESSAGES } from "@/i18n/messages/viacep";
import { useTempestText } from "@/i18n/use-tempest-text";

export interface ViaCEPResult {
    cep: string;
    logradouro: string;
    complemento: string;
    bairro: string;
    localidade: string;
    uf: string;
    ibge?: string;
    gia?: string;
    ddd?: string;
    siafi?: string;
}

/**
 * Why a lookup failed, for the app to branch on without comparing message text.
 *
 * - `"invalid"`: the input does not have 8 digits; no request was made.
 * - `"not-found"`: ViaCEP answered `{ erro: true }`.
 * - `"unavailable"`: the request failed, ViaCEP answered a non-2xx status, or the
 *   body was not JSON (a proxy error page, maintenance HTML).
 */
export type ViaCEPErrorCode = "invalid" | "not-found" | "unavailable";

export interface UseViaCEPResult {
    loading: boolean;
    /** Message safe to show the user, or `null`. Never a parser or engine message. */
    error: string | null;
    /** Machine-readable reason behind `error`, or `null`. */
    errorCode: ViaCEPErrorCode | null;
    data: ViaCEPResult | null;
    /**
     * Fetch the given CEP (8 digits or masked). Sets `data`/`error`. Returns the
     * result, or `null` on failure and when a newer `lookup` (or `reset`)
     * superseded this one.
     */
    lookup: (cep: string) => Promise<ViaCEPResult | null>;
    /** Clear the state and abort the lookup in flight, if any. */
    reset: () => void;
}

/** Options for {@link useViaCEP}. */
export interface UseViaCEPOptions {
    /**
     * The text of `error` for each {@link ViaCEPErrorCode}, replacing the SDK's
     * sentence. Codes left out keep it.
     *
     * Wins over the app's catalog. Read when `error` is read, so a change re-labels
     * an error already on screen without a new lookup.
     */
    messages?: Partial<Record<ViaCEPErrorCode, string>>;
}

/** Catalog key of each {@link ViaCEPErrorCode}, under `tempest.viaCep.*`. */
const VIACEP_ERROR_KEYS = {
    invalid: "tempest.viaCep.invalid",
    "not-found": "tempest.viaCep.notFound",
    unavailable: "tempest.viaCep.unavailable",
} as const satisfies Record<ViaCEPErrorCode, keyof (typeof VIACEP_MESSAGES)["pt-BR"]>;

/**
 * React hook for the public ViaCEP service (`viacep.com.br`). No backend
 * required. Returns address fields when the CEP exists, or sets `error` and
 * `errorCode` otherwise.
 *
 * Only the latest call writes state. Each `lookup` aborts the request before it
 * and ignores whatever that request resolves to, so a slow answer for a CEP the
 * user already corrected cannot overwrite the newer one (#849). `reset()` and
 * unmount abort the request in flight the same way.
 *
 * `error` is always one of three fixed sentences, never a parser message. A
 * non-2xx response or a body that is not JSON is `"unavailable"` instead of the
 * raw `JSON.parse` message, which used to surface as
 * `Unexpected token '<', "<html>502 "... is not valid JSON` (#848).
 *
 * The sentence follows the active `I18nProvider` (#888): the app's catalog under
 * `tempest.viaCep.*`, then English for `en`/`en-*` and pt-BR for any other
 * locale. With no provider it is pt-BR, as it always was. `options.messages`
 * wins over both.
 *
 * @param options - See {@link UseViaCEPOptions}.
 * @returns The lookup state and its `lookup`/`reset` controls.
 */
export function useViaCEP(options: UseViaCEPOptions = {}): UseViaCEPResult {
    const { messages } = options;
    const text = useTempestText(VIACEP_MESSAGES);
    const [loading, setLoading] = useState<boolean>(false);
    const [errorCode, setErrorCode] = useState<ViaCEPErrorCode | null>(null);
    const [data, setData] = useState<ViaCEPResult | null>(null);
    const controllerRef = useRef<AbortController | null>(null);

    const supersede = useCallback((): AbortController => {
        controllerRef.current?.abort();
        const controller = new AbortController();
        controllerRef.current = controller;
        return controller;
    }, []);

    useEffect(() => {
        return () => controllerRef.current?.abort();
    }, []);

    const lookup = useCallback(
        async (cep: string): Promise<ViaCEPResult | null> => {
            const controller = supersede();
            const digits = cep.replace(/\D/g, "");
            if (digits.length !== 8) {
                setLoading(false);
                setErrorCode("invalid");
                return null;
            }
            setLoading(true);
            setErrorCode(null);
            let code: ViaCEPErrorCode | null = null;
            let result: ViaCEPResult | null = null;
            try {
                const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
                    signal: controller.signal,
                });
                if (!response.ok) {
                    code = "unavailable";
                } else {
                    const json = (await response.json()) as ViaCEPResult & { erro?: unknown };
                    if (json.erro === true || json.erro === "true") code = "not-found";
                    else result = json;
                }
            } catch {
                code = "unavailable";
            }
            if (controller.signal.aborted) return null;
            controllerRef.current = null;
            setErrorCode(code);
            setData(result);
            setLoading(false);
            return result;
        },
        [supersede],
    );

    const reset = useCallback(() => {
        controllerRef.current?.abort();
        controllerRef.current = null;
        setLoading(false);
        setErrorCode(null);
        setData(null);
    }, []);

    return {
        loading,
        error: errorCode ? (messages?.[errorCode] ?? text.t(VIACEP_ERROR_KEYS[errorCode])) : null,
        errorCode,
        data,
        lookup,
        reset,
    };
}
