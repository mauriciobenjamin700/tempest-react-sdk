import { render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AIChat, AIChatTurn } from "@/components/AIChat";
import { Chat, ChatBubble } from "@/components/Chat";
import type { ChatMessage } from "@/components/Chat";
import { CodeBlock } from "@/components/CodeBlock";
import { FilterBar, describeFilter } from "@/components/FilterBar";
import type { Filter, FilterField } from "@/components/FilterBar";
import { useOptionLabels, withAllOption, withEmptyOption } from "@/components/Select";
import { Tour } from "@/components/Tour";
import { Transfer } from "@/components/Transfer";
import { I18nProvider } from "./I18nProvider";
import type { Catalog } from "./create-i18n";
import { countSentence, useTempestStrings } from "./use-tempest-text";

/**
 * Render under an `I18nProvider` with nothing persisted.
 *
 * @param locale - Active locale.
 * @param ui - What to render.
 * @param messages - The app's catalog.
 * @returns The render result.
 */
function inLocale(locale: string, ui: ReactNode, messages: Catalog = { [locale]: {} }) {
    return render(
        <I18nProvider locale={locale} messages={messages} storageKey={null}>
            {ui}
        </I18nProvider>,
    );
}

/**
 * A provider wrapper for `renderHook`.
 *
 * @param locale - Active locale.
 * @param messages - The app's catalog.
 * @returns The wrapper component.
 */
function wrapper(locale: string, messages: Catalog = { [locale]: {} }) {
    return function Wrapper({ children }: { children: ReactNode }) {
        return (
            <I18nProvider locale={locale} messages={messages} storageKey={null}>
                {children}
            </I18nProvider>
        );
    };
}

const NESTED = {
    "pt-BR": {
        title: "Título",
        errors: { denied: "Acesso negado." },
        items_one: "{count} item",
        items_other: "{count} itens",
    },
    en: {
        title: "Title",
        errors: { denied: "Access denied." },
        items_one: "{count} item",
        items_other: "{count} items",
    },
} as const;

describe("useTempestStrings reaches every sentence of a table (#878)", () => {
    it("reads nested groups and counted pairs from the catalog under their path", () => {
        const { result } = renderHook(
            () => useTempestStrings(undefined, NESTED, "tempest.sample"),
            {
                wrapper: wrapper("es", {
                    es: {
                        "tempest.sample.errors.denied": "Acceso denegado.",
                        "tempest.sample.items_other": "{count} elementos",
                    },
                }),
            },
        );
        const { strings } = result.current;
        expect(strings.title).toBe("Título");
        expect(strings.errors.denied).toBe("Acceso denegado.");
        expect(countSentence(strings, "items", 1)).toBe("1 item");
        expect(countSentence(strings, "items", 3)).toBe("3 elementos");
    });

    it("keeps the built-in table untouched with no provider", () => {
        const { result } = renderHook(() => useTempestStrings(undefined, NESTED, "tempest.sample"));
        expect(result.current.strings).toBe(NESTED["pt-BR"]);
    });
});

describe("number-built sentences go through the catalog (#878)", () => {
    beforeEach(() => {
        Element.prototype.scrollIntoView = vi.fn();
        vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
            callback(0);
            return 0;
        });
        vi.stubGlobal("cancelAnimationFrame", () => {});
    });

    const steps = [
        { target: "#a", body: "Primeiro" },
        { target: "#b", body: "Segundo" },
    ];

    it("fills Tour's progress in pt-BR with no provider and in English under en", () => {
        const first = render(<Tour steps={steps} open onClose={vi.fn()} />);
        expect(screen.getByText("Passo 1 de 2")).toBeInTheDocument();
        first.unmount();

        inLocale("en", <Tour steps={steps} open onClose={vi.fn()} />);
        expect(screen.getByText("Step 1 of 2")).toBeInTheDocument();
    });

    it("lets the catalog translate Tour's progress with its placeholders", () => {
        inLocale("es", <Tour steps={steps} open onClose={vi.fn()} />, {
            es: { "tempest.tour.progress": "Paso {current} de {total}" },
        });
        expect(screen.getByText("Paso 1 de 2")).toBeInTheDocument();
    });

    it("lets the catalog translate Transfer's checked count", () => {
        inLocale(
            "es",
            <Transfer
                items={[
                    { id: "a", label: "Ana" },
                    { id: "b", label: "Bia" },
                ]}
                value={[]}
                onChange={vi.fn()}
            />,
            { es: { "tempest.transfer.selected": "{count} de {total} marcados (es)" } },
        );
        expect(screen.getByText("0 de 2 marcados (es)")).toBeInTheDocument();
    });

    const fields: FilterField[] = [
        {
            name: "status",
            label: "Estado",
            type: "select",
            options: [{ value: "paid", label: "Pagado" }],
        },
    ];
    const filters: Filter[] = [{ field: "status", operator: "eq", value: "paid" }];

    it("lets the catalog translate FilterBar's operators and its active count", () => {
        inLocale("es", <FilterBar fields={fields} value={filters} onChange={vi.fn()} />, {
            es: {
                "tempest.filterBar.operators.eq": "es",
                "tempest.filterBar.active_one": "{count} filtro activo",
                "tempest.filterBar.remove": "Quitar filtro: {description}",
            },
        });
        expect(screen.getByText("Estado es Pagado")).toBeInTheDocument();
        expect(screen.getByText("1 filtro activo")).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Quitar filtro: Estado es Pagado" }),
        ).toBeInTheDocument();
    });

    it("keeps FilterBar's pt-BR words with no provider", () => {
        render(<FilterBar fields={fields} value={filters} onChange={vi.fn()} />);
        expect(screen.getByText("Estado é Pagado")).toBeInTheDocument();
        expect(screen.getByText("1 filtro ativo")).toBeInTheDocument();
    });

    it("describes a filter with the words the caller passes, and keeps the locale default", () => {
        const range: Filter = { field: "status", operator: "between", value: ["a", "b"] };
        expect(describeFilter(range, fields)).toBe("Estado entre a e b");
        expect(describeFilter(range, fields, "en")).toBe("Estado between a and b");
        expect(
            describeFilter(range, fields, "pt-BR", {
                operators: { ...FILTER_OPERATORS_ES },
                and: "y",
            }),
        ).toBe("Estado entre a y b");
    });
});

const FILTER_OPERATORS_ES = {
    eq: "es",
    ne: "no es",
    contains: "contiene",
    gt: "mayor que",
    gte: "al menos",
    lt: "menor que",
    lte: "como mucho",
    between: "entre",
    in: "es uno de",
    empty: "está vacío",
    notEmpty: "no está vacío",
} as const;

const message = (overrides: Partial<ChatMessage>): ChatMessage => ({
    id: "m1",
    authorId: "me",
    sentAt: new Date(2026, 0, 10, 12).getTime(),
    body: "oi",
    ...overrides,
});

describe("Chat and AIChat read the catalog (#878)", () => {
    beforeEach(() => {
        Element.prototype.scrollIntoView = vi.fn();
    });

    it("keeps the pt-BR thread with no provider", () => {
        render(
            <Chat
                messages={[message({ receipt: { deliveredTo: 9, readBy: 4, totalRecipients: 9 } })]}
                currentUserId="me"
                typing={["Ana"]}
            />,
        );
        expect(screen.getByRole("log", { name: "Conversa" })).toBeInTheDocument();
        expect(screen.getByText("Ana está digitando…")).toBeInTheDocument();
        expect(screen.getByText("Lida por 4 de 9")).toBeInTheDocument();
    });

    it("reads the thread, the typing line, the bubble and its receipt from the catalog", () => {
        inLocale(
            "es",
            <Chat
                messages={[
                    message({
                        receipt: { deliveredTo: 9, readBy: 4, totalRecipients: 9 },
                        quote: { messageId: "m0", kind: "image" },
                        reactions: [{ emoji: "👍", count: 2 }],
                    }),
                ]}
                currentUserId="me"
                typing={["Ana"]}
            />,
            {
                es: {
                    "tempest.chat.thread": "Conversación",
                    "tempest.chat.typingOne": "{name} está escribiendo…",
                    "tempest.chat.readSome": "Leído por {read} de {total}",
                    "tempest.chat.quoteKind.image": "Foto (es)",
                    "tempest.chat.react_other": "{emoji}, {count} personas (es)",
                },
            },
        );
        expect(screen.getByRole("log", { name: "Conversación" })).toBeInTheDocument();
        expect(screen.getByText("Ana está escribiendo…")).toBeInTheDocument();
        expect(screen.getByText("Leído por 4 de 9")).toBeInTheDocument();
        expect(screen.getByText("Foto (es)")).toBeInTheDocument();
        expect(screen.getByText("👍, 2 personas (es)")).toBeInTheDocument();
    });

    it("lets a standalone ChatBubble follow the provider when locale is omitted", () => {
        inLocale(
            "en",
            <ul>
                <ChatBubble message={message({ status: "failed" })} own onRetry={vi.fn()} />
            </ul>,
        );
        expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    });

    it("reads AIChat's composer and empty state from the catalog", () => {
        inLocale("es", <AIChat messages={[]} onSend={vi.fn()} />, {
            es: {
                "tempest.aiChat.empty": "Empieza la conversación",
                "tempest.aiChat.send": "Enviar (es)",
            },
        });
        expect(screen.getByText("Empieza la conversación")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Enviar (es)" })).toBeInTheDocument();
    });

    it("lets a code block inside an AIChatTurn read the catalog under a provider", () => {
        inLocale(
            "es",
            <AIChatTurn
                message={{ id: "c", role: "assistant", content: "```ts\nconst a = 1;\n```" }}
            />,
            {
                es: {
                    "tempest.copyButton.copy": "Copiar (es)",
                    "tempest.codeBlock.blockIn": "Código {language} (es)",
                },
            },
        );
        expect(screen.getAllByRole("button", { name: "Copiar (es)" }).length).toBeGreaterThan(0);
        expect(screen.getByRole("group", { name: "Código typescript (es)" })).toBeInTheDocument();
    });
});

describe("CodeBlock reads the catalog (#878)", () => {
    it("keeps the pt-BR region name with no provider", () => {
        render(<CodeBlock code="const a = 1;" language="ts" copyable={false} />);
        expect(
            screen.getByRole("group", { name: "Bloco de código em typescript" }),
        ).toBeInTheDocument();
    });

    it("names the region in English under en and from the catalog in another language", () => {
        const en = inLocale("en", <CodeBlock code="x" copyable={false} />);
        expect(screen.getByRole("group", { name: "Code block" })).toBeInTheDocument();
        en.unmount();

        inLocale("es", <CodeBlock code="x" filename="a.ts" copyable={false} />, {
            es: { "tempest.codeBlock.file": "Código: {filename} (es)" },
        });
        expect(screen.getByRole("group", { name: "Código: a.ts (es)" })).toBeInTheDocument();
    });
});

describe("useOptionLabels gives the Select helpers the active language (#878)", () => {
    it("returns the pt-BR labels with no provider, the same the helpers default to", () => {
        const { result } = renderHook(() => useOptionLabels());
        expect(result.current).toEqual({ all: "Todos", empty: "— Não definido —" });
        expect(withAllOption([])[0].label).toBe(result.current.all);
        expect(withEmptyOption([])[0].label).toBe(result.current.empty);
    });

    it("returns English under en and the catalog's sentence in another language", () => {
        const en = renderHook(() => useOptionLabels(), { wrapper: wrapper("en") });
        expect(en.result.current).toEqual({ all: "All", empty: "— Not set —" });

        const es = renderHook(() => useOptionLabels(), {
            wrapper: wrapper("es", { es: { "tempest.select.all": "Todos (es)" } }),
        });
        expect(withAllOption([], es.result.current.all)[0].label).toBe("Todos (es)");
    });
});
