import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useViaCEP } from "./use-viacep";

const PAULISTA = {
    cep: "01310-100",
    logradouro: "Av. Paulista",
    complemento: "",
    bairro: "Bela Vista",
    localidade: "São Paulo",
    uf: "SP",
};

/**
 * A `fetch` stub whose responses the test releases by hand, in any order.
 *
 * @returns The stub, the pending resolvers in call order, and the signals each
 *   call received.
 */
function deferredFetch(): {
    resolvers: Array<(response: Response) => void>;
    signals: Array<AbortSignal | undefined>;
} {
    const resolvers: Array<(response: Response) => void> = [];
    const signals: Array<AbortSignal | undefined> = [];
    vi.stubGlobal(
        "fetch",
        vi.fn(
            (_url: string, init?: RequestInit) =>
                new Promise<Response>((resolve) => {
                    resolvers.push(resolve);
                    signals.push(init?.signal ?? undefined);
                }),
        ),
    );
    return { resolvers, signals };
}

describe("useViaCEP", () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it("rejects invalid CEPs without fetching", async () => {
        const fetchSpy = vi.spyOn(global, "fetch");
        const { result } = renderHook(() => useViaCEP());
        await act(async () => {
            await result.current.lookup("123");
        });
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(result.current.error).toBe("CEP inválido.");
        expect(result.current.errorCode).toBe("invalid");
    });

    it("returns ViaCEP payload on success", async () => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(PAULISTA)));
        const { result } = renderHook(() => useViaCEP());
        let returned: unknown;
        await act(async () => {
            returned = await result.current.lookup("01310-100");
        });
        expect(result.current.data?.uf).toBe("SP");
        expect(returned).toEqual(PAULISTA);
        expect(result.current.error).toBeNull();
        expect(result.current.errorCode).toBeNull();
    });

    it.each([true, "true"])("sets not-found when ViaCEP returns { erro: %j }", async (erro) => {
        vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ erro })));
        const { result } = renderHook(() => useViaCEP());
        await act(async () => {
            await result.current.lookup("00000-000");
        });
        expect(result.current.error).toBe("CEP não encontrado.");
        expect(result.current.errorCode).toBe("not-found");
        expect(result.current.data).toBeNull();
    });
});

describe("useViaCEP shows a readable error when ViaCEP is down (#848)", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("a 5xx with an HTML body is 'unavailable', not the JSON parser message", async () => {
        vi.stubGlobal(
            "fetch",
            vi
                .fn()
                .mockResolvedValue(new Response("<html>502 Bad Gateway</html>", { status: 502 })),
        );
        const { result } = renderHook(() => useViaCEP());
        let returned: unknown = "unset";
        await act(async () => {
            returned = await result.current.lookup("01001000");
        });
        expect(returned).toBeNull();
        expect(result.current.errorCode).toBe("unavailable");
        expect(result.current.error).toBe("Serviço de CEP indisponível. Tente novamente.");
        expect(result.current.error).not.toMatch(/JSON|token/i);
        expect(result.current.loading).toBe(false);
    });

    it("a 200 whose body is not JSON is 'unavailable' too", async () => {
        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue(new Response("<html>maintenance</html>", { status: 200 })),
        );
        const { result } = renderHook(() => useViaCEP());
        await act(async () => {
            await result.current.lookup("01001000");
        });
        expect(result.current.errorCode).toBe("unavailable");
    });

    it("a failed request clears the address of the previous CEP", async () => {
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce(Response.json(PAULISTA))
            .mockRejectedValueOnce(new TypeError("Failed to fetch"));
        vi.stubGlobal("fetch", fetchMock);
        const { result } = renderHook(() => useViaCEP());
        await act(async () => {
            await result.current.lookup("01310100");
        });
        expect(result.current.data?.uf).toBe("SP");
        await act(async () => {
            await result.current.lookup("20040002");
        });
        expect(result.current.data).toBeNull();
        expect(result.current.errorCode).toBe("unavailable");
    });
});

describe("useViaCEP keeps only the latest lookup (#849)", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("a slow answer for an older CEP does not overwrite the newer one", async () => {
        const { resolvers } = deferredFetch();
        const { result } = renderHook(() => useViaCEP());
        let first!: Promise<unknown>;
        let second!: Promise<unknown>;
        act(() => {
            first = result.current.lookup("01001000");
            second = result.current.lookup("20040002");
        });
        await act(async () => {
            resolvers[1](Response.json({ ...PAULISTA, cep: "20040-002", uf: "RJ" }));
            await second;
            resolvers[0](Response.json({ ...PAULISTA, cep: "01001-000" }));
            await first;
        });
        expect(result.current.data?.cep).toBe("20040-002");
        await expect(first).resolves.toBeNull();
    });

    it("a new lookup aborts the request before it", () => {
        const { signals } = deferredFetch();
        const { result } = renderHook(() => useViaCEP());
        act(() => {
            void result.current.lookup("01001000");
            void result.current.lookup("20040002");
        });
        expect(signals[0]?.aborted).toBe(true);
        expect(signals[1]?.aborted).toBe(false);
    });

    it("the superseded request neither sets error nor ends the newer one's loading", async () => {
        const { resolvers } = deferredFetch();
        const { result } = renderHook(() => useViaCEP());
        let first!: Promise<unknown>;
        act(() => {
            first = result.current.lookup("01001000");
            void result.current.lookup("20040002");
        });
        await act(async () => {
            resolvers[0](new Response("down", { status: 503 }));
            await first;
        });
        expect(result.current.error).toBeNull();
        expect(result.current.loading).toBe(true);
    });

    it("an invalid CEP typed while a lookup is in flight wins over it", async () => {
        const { resolvers, signals } = deferredFetch();
        const { result } = renderHook(() => useViaCEP());
        let first!: Promise<unknown>;
        act(() => {
            first = result.current.lookup("01001000");
        });
        await act(async () => {
            await result.current.lookup("123");
        });
        await act(async () => {
            resolvers[0](Response.json(PAULISTA));
            await first;
        });
        expect(signals[0]?.aborted).toBe(true);
        expect(result.current.errorCode).toBe("invalid");
        expect(result.current.data).toBeNull();
        expect(result.current.loading).toBe(false);
    });

    it("reset() aborts the request in flight and its answer is dropped", async () => {
        const { resolvers, signals } = deferredFetch();
        const { result } = renderHook(() => useViaCEP());
        let first!: Promise<unknown>;
        act(() => {
            first = result.current.lookup("01001000");
        });
        act(() => result.current.reset());
        await act(async () => {
            resolvers[0](Response.json(PAULISTA));
            await first;
        });
        expect(signals[0]?.aborted).toBe(true);
        expect(result.current.data).toBeNull();
        expect(result.current.loading).toBe(false);
    });

    it("unmount aborts the request in flight", () => {
        const { signals } = deferredFetch();
        const { result, unmount } = renderHook(() => useViaCEP());
        act(() => {
            void result.current.lookup("01001000");
        });
        unmount();
        expect(signals[0]?.aborted).toBe(true);
    });
});
