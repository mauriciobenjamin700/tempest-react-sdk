import { afterEach, describe, expect, it, vi } from "vitest";
import { createWebSocket } from "./create-web-socket";

const CONNECTING = 0;
const OPEN = 1;
const CLOSING = 2;
const CLOSED = 3;

/**
 * A WebSocket whose `close()` only starts the closing handshake.
 *
 * The browser fires `close` a round trip later, not inside `close()`, and the
 * window in between is where a controller can already be on its next socket.
 * `finishClose` delivers that late event through whatever handler is attached.
 */
class DeferredCloseSocket {
    static instances: DeferredCloseSocket[] = [];
    static CONNECTING = CONNECTING;
    static OPEN = OPEN;
    static CLOSING = CLOSING;
    static CLOSED = CLOSED;
    onopen: ((event: Event) => void) | null = null;
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: ((event: Event) => void) | null = null;
    onclose: ((event: CloseEvent) => void) | null = null;
    readyState: number = CONNECTING;
    send = vi.fn();
    close = vi.fn((code?: number) => {
        this.readyState = CLOSING;
        this.closeCode = code ?? 1000;
    });
    private closeCode: number = 1000;

    constructor(public url: string) {
        DeferredCloseSocket.instances.push(this);
    }

    open(): void {
        this.readyState = OPEN;
        this.onopen?.(new Event("open"));
    }

    receive(data: string): void {
        this.onmessage?.({ data } as MessageEvent);
    }

    finishClose(code: number = this.closeCode): void {
        this.readyState = CLOSED;
        this.onclose?.({ code, wasClean: true, reason: "" } as CloseEvent);
    }
}

function install(): void {
    DeferredCloseSocket.instances = [];
    vi.stubGlobal("WebSocket", DeferredCloseSocket as unknown as typeof WebSocket);
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe("createWebSocket — a socket let go by close()", () => {
    it("cannot act on the socket reconnect() opened after it", () => {
        install();
        const onMessage = vi.fn();
        const onLost = vi.fn();
        const onClose = vi.fn();
        const controller = createWebSocket<string>("wss://x", {
            parser: (raw) => raw,
            onMessage,
            onLost,
            onClose,
        });
        const first = DeferredCloseSocket.instances[0];
        first.open();

        controller.close(4401);
        controller.reconnect();
        const second = DeferredCloseSocket.instances[1];
        second.open();
        first.receive("stale");
        first.finishClose();

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onLost).not.toHaveBeenCalled();
        expect(controller.status).toBe("open");
        expect(controller.send("hi")).toBe(true);
        expect(second.send).toHaveBeenCalledWith("hi");

        second.receive("fresh");
        expect(onMessage.mock.calls.map(([message]) => message.data)).toEqual(["fresh"]);

        controller.close();
        expect(second.close).toHaveBeenCalledTimes(1);
    });

    it("leaves the handshake deadline of the next socket armed", async () => {
        vi.useFakeTimers();
        install();
        const controller = createWebSocket("wss://x", {
            handshakeTimeout: 100,
            initialBackoff: 10_000,
            jitter: 0,
        });
        const first = DeferredCloseSocket.instances[0];
        first.open();

        controller.close();
        controller.reconnect();
        const second = DeferredCloseSocket.instances[1];
        first.finishClose();
        await vi.advanceTimersByTimeAsync(150);

        expect(second.close).toHaveBeenCalledTimes(1);
        expect(controller.status).not.toBe("connecting");
        controller.close();
    });

    it("still reports its own close when nothing replaced it", () => {
        install();
        const onClose = vi.fn();
        const onStatusChange = vi.fn();
        const controller = createWebSocket("wss://x", { onClose, onStatusChange });
        const socket = DeferredCloseSocket.instances[0];
        socket.open();

        controller.close();
        onStatusChange.mockClear();
        socket.finishClose();

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onStatusChange).not.toHaveBeenCalled();
        expect(controller.status).toBe("closed");
        expect(DeferredCloseSocket.instances).toHaveLength(1);
    });
});
