import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ReactNode } from "react";

import { I18nProvider } from "../i18n/I18nProvider";
import { DEFAULT_API_ERROR_STRINGS } from "./describe-api-error";
import { TempestApiError } from "./errors";
import { useDescribeApiError } from "./use-describe-api-error";

const OFFLINE = new TempestApiError({ status: 0, detail: "Network request failed" });

const VALIDATION = new TempestApiError({
    status: 422,
    detail: "email: Field required",
    fields: { email: "Field required" },
});

const withCatalog =
    (messages: Record<string, Record<string, string>>, locale = "en") =>
    ({ children }: { children: ReactNode }) => (
        <I18nProvider locale={locale} messages={messages} storageKey={null}>
            {children}
        </I18nProvider>
    );

describe("useDescribeApiError", () => {
    it("works with no provider at all, since i18n is opt-in", () => {
        const { result } = renderHook(() => useDescribeApiError());
        expect(result.current(OFFLINE, "fallback")).toBe(DEFAULT_API_ERROR_STRINGS.offline);
    });

    it("translates the validation sentence through the catalog", () => {
        const { result } = renderHook(() => useDescribeApiError(), {
            wrapper: withCatalog({
                en: { "tempest.error.validation": "Check the highlighted fields." },
            }),
        });
        expect(result.current(VALIDATION, "fallback")).toBe("Check the highlighted fields.");
    });

    /**
     * Inverted in #888. Before it, a miss under an `en` provider fell back to the
     * pt-BR default, because `tempest.error.*` was not in `TEMPEST_MESSAGES` and
     * the hook had no English table: an English app showed pt-BR on every failed
     * form. The rule is now the components' one — English for `en`/`en-*`, pt-BR
     * for any other locale.
     */
    it("falls back to the English table when an en catalog never defined the validation key", () => {
        const { result } = renderHook(() => useDescribeApiError(), {
            wrapper: withCatalog({ en: { "some.other.key": "nope" } }),
        });
        expect(result.current(VALIDATION, "fallback")).toBe(
            "Check the highlighted fields and try again.",
        );
    });

    it("falls back to pt-BR when a non-English catalog never defined the validation key", () => {
        const { result } = renderHook(() => useDescribeApiError(), {
            wrapper: withCatalog({ es: { "some.other.key": "nope" } }, "es"),
        });
        expect(result.current(VALIDATION, "fallback")).toBe(DEFAULT_API_ERROR_STRINGS.validation);
    });

    it("uses the catalog sentence when the key is defined", () => {
        const { result } = renderHook(() => useDescribeApiError(), {
            wrapper: withCatalog({
                en: { "tempest.error.offline": "You appear to be offline." },
            }),
        });
        expect(result.current(OFFLINE, "fallback")).toBe("You appear to be offline.");
    });

    /** Inverted in #888 for the same reason as the validation miss above. */
    it("falls back to the built-in sentence of the locale instead of printing the raw key", () => {
        const { result } = renderHook(() => useDescribeApiError(), {
            wrapper: withCatalog({ en: { "other.key": "x" } }),
        });
        expect(result.current(OFFLINE, "fallback")).toBe(
            "Can't reach the server. Check your connection and try again.",
        );
        expect(result.current(OFFLINE, "fallback")).not.toBe("tempest.error.offline");
    });

    it("runs the same funnel as the pure function for everything else", () => {
        const { result } = renderHook(() => useDescribeApiError(), {
            wrapper: withCatalog({ en: { "tempest.error.offline": "Offline." } }),
        });
        const error = new TempestApiError({ status: 422, detail: "CPF já cadastrado" });
        expect(result.current(error, "fallback")).toBe("CPF já cadastrado");
        expect(result.current(new TempestApiError({ status: 500, detail: "Erro 500" }), "F")).toBe(
            "F (HTTP 500)",
        );
    });

    it("keeps the same function identity across renders", () => {
        const { result, rerender } = renderHook(() => useDescribeApiError());
        const first = result.current;
        rerender();
        expect(result.current).toBe(first);
    });
});

/**
 * The miss is the i18n layer's answer now, not a guess from out here.
 *
 * The hook used to decide "the catalog does not define this" by comparing `t`'s
 * result against the key it had just passed in. A catalog that maps
 * `tempest.error.offline` to the literal string `tempest.error.offline` — which is
 * what a machine-generated or placeholder catalog does — was therefore read as a
 * miss, and the app got pt-BR while its catalog had answered.
 */
describe("useDescribeApiError — catalog that maps a key to itself", () => {
    it("uses the catalog's answer instead of reading it as a miss", () => {
        const { result } = renderHook(() => useDescribeApiError(), {
            wrapper: withCatalog({
                en: { "tempest.error.offline": "tempest.error.offline" },
            }),
        });

        expect(result.current(OFFLINE, "Falhou")).toBe("tempest.error.offline");
        expect(result.current(OFFLINE, "Falhou")).not.toBe(DEFAULT_API_ERROR_STRINGS.offline);
    });
});

describe("useDescribeApiError — a sentença de campo único chega ao componente", () => {
    /**
     * O caminho que quase não existiu.
     *
     * O hook resolve `validation` pelo catálogo e a passa **sempre**, traduzida ou
     * no default pt-BR. Se `validation` desligasse a sentença de campo único, a
     * correção da #302 valeria só para quem chama a função pura — nenhum
     * componente. Estes testes fixam que ela chega pelo hook, e que
     * `useDetail: false` continua sendo o jeito de recusá-la.
     */
    const NAMED = new TempestApiError({
        status: 422,
        detail: "CPF ou CNPJ inválido",
        fields: { cpf_cnpj: "CPF ou CNPJ inválido" },
    });

    it("mostra a sentença do backend mesmo sem provider", () => {
        const { result } = renderHook(() => useDescribeApiError());
        expect(result.current(NAMED, "fallback")).toBe("CPF ou CNPJ inválido");
    });

    it("mostra a sentença do backend mesmo com catálogo definindo a frase de validação", () => {
        const { result } = renderHook(() => useDescribeApiError(), {
            wrapper: withCatalog({
                en: { "tempest.error.validation": "Check the highlighted fields." },
            }),
        });
        expect(result.current(NAMED, "fallback")).toBe("CPF ou CNPJ inválido");
    });

    it("e o catálogo volta a mandar quando o chamador passa useDetail: false", () => {
        const { result } = renderHook(() => useDescribeApiError(), {
            wrapper: withCatalog({
                en: { "tempest.error.validation": "Check the highlighted fields." },
            }),
        });
        expect(result.current(NAMED, "fallback", { useDetail: false })).toBe(
            "Check the highlighted fields.",
        );
    });

    it("o 422 multi-campo continua na frase do catálogo", () => {
        const { result } = renderHook(() => useDescribeApiError(), {
            wrapper: withCatalog({
                en: { "tempest.error.validation": "Check the highlighted fields." },
            }),
        });
        expect(result.current(VALIDATION, "fallback")).toBe("Check the highlighted fields.");
    });
});
