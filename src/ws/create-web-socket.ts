/**
 * @tempest-limits file-lines, function-lines — reconnect with backoff, heartbeat,
 * the handshake and silence timers that detect a link which never fails out loud,
 * the send queue that survives a disconnect and the listener set that must be re-
 * attached to each new socket — one connection's lifetime, one closure. The queue
 * and the reconnect timer are the same decision seen twice.
 */
import {
    backoffDelay,
    isRejectionCloseCode,
    shouldRetryClose,
    type WebSocketLostReason,
} from "./resilience";
import { WebSocketOpenError } from "./errors";
import { decodeFrame } from "../utils/json-frame";
import { ownerFingerprint } from "../utils/owner-fingerprint";
import type { SchemaIssue, SchemaLike } from "../utils/schema-like";

export type WebSocketStatus = "idle" | "connecting" | "open" | "closing" | "closed" | "error";

export interface WebSocketMessage<T> {
    /** Parsed payload — validated when `schema` is set, JSON-decoded when possible, raw string otherwise. */
    data: T;
    /** The original `MessageEvent`. */
    raw: MessageEvent;
}

export interface CreateWebSocketOptions<T> {
    /** Subprotocol(s) forwarded to the `WebSocket` constructor. */
    protocols?: string | string[];
    /** Max reconnect attempts. Default: 10. Pass 0 to disable. */
    maxRetries?: number;
    /** Initial backoff (ms). Doubles each attempt, capped at `maxBackoff`. Default: 1000. */
    initialBackoff?: number;
    /** Maximum backoff (ms). Default: 30000. */
    maxBackoff?: number;
    /**
     * Fraction of each backoff delay added at random, 0–1. Default: 0.3.
     *
     * Matters when the *server* is what went down: every client retries on the
     * same schedule, so the box comes back up into a synchronized stampede. Pass
     * `0` for a fixed schedule.
     */
    jitter?: number;
    /**
     * How long one handshake may stay in `CONNECTING` before the attempt is
     * abandoned and retried (ms). Default: 8000. Pass 0 to disable.
     *
     * A `WebSocket` that cannot reach its server does not necessarily fail: it
     * sits in `CONNECTING` firing neither `open` nor `close` nor `error`. A retry
     * chain built only on those events stops on its first hung attempt and never
     * moves again — and hung, rather than refused, is precisely how a bad mobile
     * link behaves, which is the case reconnection exists for.
     */
    handshakeTimeout?: number;
    /**
     * Silence tolerated on an open socket before the link is treated as dead (ms).
     * Default: 0 (off).
     *
     * The socket only reports a connection that closes cleanly. A link that dies
     * mid-flight leaves `readyState` at `OPEN` on this side with nothing ever
     * arriving again, so silence is the only symptom available. The timer is
     * re-armed by **any** inbound frame, not just by pings — traffic is traffic.
     *
     * Set it to a comfortable multiple of the server's ping interval (2.5× is a
     * good default) so one dropped ping is not mistaken for an outage. When the
     * server announces its own interval in the handshake, feed that back with
     * {@link WebSocketController.setSilenceTimeout} instead of hard-coding the
     * value on both ends.
     */
    silenceTimeout?: number;
    /**
     * Suspend the retry schedule while `navigator.onLine` is false, and resume on
     * the `online` event. Default: true.
     *
     * Burning retries against a radio that is switched off is how a phone
     * exhausts its budget inside a tunnel and gives up exactly when it comes out
     * the other side.
     */
    waitForOnline?: boolean;
    /**
     * Ping interval (ms). When set, the client sends `pingPayload` periodically
     * to keep the socket alive. Default: 0 (disabled).
     *
     * Leave it off against a `tempest-fastapi-sdk` server: that server pings on
     * its own and answers a client-sent `{"type":"ping"}` with nothing, while a
     * strict handler rejects the unknown frame. What it needs from the client
     * is the `pong` reply, which `respondToPing` sends for you.
     */
    pingInterval?: number;
    /** Payload sent on each ping. Default: `JSON.stringify({ type: "ping" })`. */
    pingPayload?: string | Blob | BufferSource;
    /**
     * Reply to a server `{"type":"ping"}` with `pongPayload`. Default: true.
     *
     * `tempest-fastapi-sdk` closes a socket with code `4408` when no `pong`
     * arrives within `WS_HEARTBEAT_TIMEOUT_SECONDS`, so a client that stays
     * silent is dropped once per timeout. The ping is still forwarded to
     * `onMessage` — the reply is sent before your handler runs.
     */
    respondToPing?: boolean;
    /** Payload sent in reply to a server ping. Default: `JSON.stringify({ type: "pong" })`. */
    pongPayload?: string | Blob | BufferSource;
    /**
     * Buffer payloads sent while the socket is not open and flush them on the
     * next `open`. Default: false — `send()` returns false and drops.
     *
     * Without it, an action fired during reconnect backoff vanishes and the UI
     * cannot tell "never sent" from "sent and ignored".
     */
    queueWhileClosed?: boolean;
    /** Cap on buffered payloads when `queueWhileClosed` is on. Default: 100. */
    maxQueuedMessages?: number;
    /**
     * Who is signed in right now — a stable, non-secret id such as the user id;
     * `null`/`undefined` when nobody is. Read when a payload is buffered by
     * `queueWhileClosed` and again when the buffer drains on the next open: a
     * payload goes out only while the same principal is signed in, and is
     * dropped otherwise.
     *
     * The URL and the protocols are fixed for the controller's life, so a socket
     * that authenticates by cookie re-handshakes as whoever is signed in at
     * reconnect time. Without this, a frame buffered by one account during the
     * backoff was sent on the reconnect under the next account's cookie when the
     * app did not `close()` the socket on logout (#531).
     *
     * Read synchronously. A non-string, non-number value (the `Promise` of an
     * `async` getter) or a getter that throws reads as nobody. Default: no
     * owner check.
     */
    getPrincipal?: () => string | number | null | undefined;
    /** Parse incoming frames. Default: JSON with raw-string fallback. */
    parser?: (raw: string) => T;
    /**
     * A frame arrived that is not valid JSON, and no `parser` was supplied.
     *
     * Registering this drops the frame instead of delivering it: the previous
     * behaviour handed `onMessage` the raw `string` announced as your message
     * type, so the failure surfaced later, at the first property access, with
     * nothing left pointing at the parse. Leave it out and that behaviour is
     * kept, with a one-time warning in development builds.
     */
    onParseError?: (error: unknown, raw: string) => void;
    /**
     * Schema every decoded frame must satisfy, from zod, valibot, arktype or
     * anything else exposing `~standard` or `.safeParse`.
     *
     * Without it nothing changes: the payload reaches `onMessage` announced as
     * `T` on the strength of the type argument alone, which is a promise about
     * the server that TypeScript cannot keep. With it, a frame that does not
     * match is **not** delivered — the same rule `onParseError` already follows —
     * and `onValidationError` hears why. The value delivered is the schema's
     * output, so coercions and defaults are honoured.
     *
     * When `parser` is also supplied, it decodes first and the schema validates
     * what it returned.
     *
     * A server ping is still answered when the schema drops it: the heartbeat is
     * the transport's contract with the server, not the app's with its payload,
     * and a socket that stops sending `pong` is closed with `4408` once per
     * timeout. For the same reason, while `respondToPing` is on, a ping the
     * schema refuses is dropped quietly — no `onValidationError`, no development
     * warning — so the schema does not have to declare the heartbeat. The validation itself must be synchronous — a frame is decoded
     * inside the `message` handler and delivered from it, so an async schema
     * would deliver frames in whatever order their validations settled; that
     * case is reported through `onValidationError` instead of awaited.
     */
    schema?: SchemaLike<T>;
    /**
     * A frame was decoded but the `schema` refused it, so it was dropped.
     *
     * The one signal that does not depend on how the app's bundler resolves
     * `process`: the one-time development warning behind `onParseError` needs
     * `isDevBuild()` to be able to answer, and this callback is the app's own.
     */
    onValidationError?: (issues: SchemaIssue[], raw: string) => void;
    onOpen?: (event: Event) => void;
    onMessage?: (message: WebSocketMessage<T>) => void;
    onClose?: (event: CloseEvent) => void;
    onError?: (event: Event) => void;
    onStatusChange?: (status: WebSocketStatus) => void;
    /**
     * A retry has been scheduled. `attempt` is 1-based, `total` is `maxRetries`.
     *
     * Reconnecting is not an error and reads badly as one: announcing every
     * attempt puts a fresh "the connection dropped" in front of someone whose
     * session is in the middle of coming back on its own. Show a quiet
     * reconnecting state here and treat {@link CreateWebSocketOptions.onLost} as
     * the failure.
     */
    onReconnecting?: (attempt: number, total: number) => void;
    /**
     * The socket is back up after at least one retry.
     *
     * Nothing is resumed for you: a server that keys state by connection sees a
     * brand-new client, so this is where the caller re-subscribes, re-joins or
     * refetches whatever the gap invalidated.
     */
    onReconnected?: () => void;
    /**
     * No further attempt will be made — `"rejected"` when the server refused the
     * client outright (close code 4400–4499, minus the 4408 heartbeat timeout),
     * `"exhausted"` when the schedule ran out.
     *
     * This is the one that deserves UI, because it is the only state the caller
     * can act on: offer a "try again" that calls
     * {@link WebSocketController.reconnect}.
     */
    onLost?: (reason: WebSocketLostReason) => void;
}

export interface WebSocketController {
    /** Send a payload over the current connection. No-op when not open. */
    send: (payload: string | Blob | BufferSource) => boolean;
    /** Close the connection and stop reconnecting. */
    close: (code?: number, reason?: string) => void;
    /** Force an immediate reconnect, resetting the retry counter. */
    reconnect: () => void;
    /**
     * Change the silence watchdog at runtime, in ms. `0` disables it.
     *
     * For the common case where the server announces its heartbeat interval in
     * the first frame, so the tolerated silence is not hard-coded on both ends:
     *
     * ```ts
     * onMessage: ({ data }) => {
     *   if (data.type === "welcome") socket.setSilenceTimeout(data.heartbeat_seconds * 2500);
     * }
     * ```
     */
    setSilenceTimeout: (ms: number) => void;
    /**
     * Resolves on the first successful open, rejects when the socket is lost
     * before ever opening, with a {@link WebSocketOpenError} whose `code` says
     * why.
     *
     * Joining and dropping are different events: a call that never connected has
     * to be reported, while one that dropped mid-session should reconnect
     * quietly. Await this for the join, handle
     * {@link CreateWebSocketOptions.onLost} for the drop. Pair it with
     * `maxRetries: 0` when the first attempt should fail fast instead of
     * spending the whole schedule on a server that is not there.
     */
    opened: Promise<void>;
    /** Current connection status. */
    readonly status: WebSocketStatus;
}

/**
 * Open a WebSocket that survives a bad network: exponential backoff with jitter,
 * a handshake timeout, a silence watchdog, optional heartbeat pings and typed
 * JSON parsing.
 *
 * Three failure modes are covered that an event-driven retry loop misses on its
 * own, because none of them fire an event: a handshake that hangs instead of
 * failing, an open socket whose link died mid-flight, and a device with its
 * radio off burning the retry budget. See `handshakeTimeout`, `silenceTimeout`
 * and `waitForOnline`.
 *
 * @param url - Full ws:// or wss:// URL.
 * @param options - Connection configuration and callbacks.
 * @returns Controller exposing `send`, `close`, `reconnect`, `setSilenceTimeout`,
 *   `opened` and `status`.
 *
 * @example
 * const socket = createWebSocket(url, {
 *   silenceTimeout: 75_000,
 *   onReconnecting: (n, total) => setBanner(`Reconectando ${n}/${total}…`),
 *   onReconnected: () => refetchEverything(),
 *   onLost: (reason) => setBanner(reason === "rejected" ? "Acesso negado" : "Sem conexão"),
 * });
 * await socket.opened;
 */
export function createWebSocket<T = unknown>(
    url: string,
    options: CreateWebSocketOptions<T> = {},
): WebSocketController {
    const {
        protocols,
        maxRetries = 10,
        initialBackoff = 1000,
        maxBackoff = 30000,
        jitter = 0.3,
        handshakeTimeout = 8000,
        silenceTimeout = 0,
        waitForOnline = true,
        pingInterval = 0,
        pingPayload = JSON.stringify({ type: "ping" }),
        respondToPing = true,
        pongPayload = JSON.stringify({ type: "pong" }),
        queueWhileClosed = false,
        maxQueuedMessages = 100,
        parser,
        onOpen,
        onMessage,
        onClose,
        onError,
        onParseError,
        schema,
        onValidationError,
        onStatusChange,
        onReconnecting,
        onReconnected,
        onLost,
    } = options;

    const { getPrincipal } = options;
    let socket: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let handshakeTimer: ReturnType<typeof setTimeout> | null = null;
    let silenceTimer: ReturnType<typeof setTimeout> | null = null;
    let onlineListener: (() => void) | null = null;
    let silenceWindow = silenceTimeout;
    let retries = 0;
    let status: WebSocketStatus = "idle";
    let closed = false;
    let everOpened = false;
    const outbox: Array<{ payload: string | Blob | BufferSource; owner: string | null }> = [];

    let settleOpen: (() => void) | null = null;
    let failOpen: ((error: Error) => void) | null = null;
    const opened = new Promise<void>((resolve, reject) => {
        settleOpen = resolve;
        failOpen = reject;
    });
    opened.catch(() => undefined);

    /** True for a decoded frame that is the server's heartbeat ping. */
    function isServerPing(data: unknown): boolean {
        return (
            typeof data === "object" &&
            data !== null &&
            (data as { type?: unknown }).type === "ping"
        );
    }

    /**
     * Whether an undelivered frame was a server ping, read from its raw text.
     *
     * The delivered path tests the decoded payload, which is what `parser` was
     * given the frame to produce. A frame `schema` refused never reaches that
     * path, and a heartbeat the app's schema does not describe is the normal
     * case rather than an exotic one — so the reply is decided from the wire
     * text instead, since the server closes with `4408` when no `pong` arrives.
     *
     * The substring test in front keeps the ordinary frame at one scan: only a
     * frame that mentions `"ping"` at all is worth parsing a second time.
     *
     * @param raw - The frame body as text.
     * @returns Whether a `pong` is owed.
     */
    function isServerPingFrame(raw: string): boolean {
        if (!raw.includes('"ping"')) return false;
        try {
            return isServerPing(JSON.parse(raw));
        } catch {
            return false;
        }
    }

    /**
     * Swallow the schema's refusal of a server ping the client answers itself.
     *
     * The heartbeat is transport, not payload: with `respondToPing` on, the
     * `pong` goes out whatever the schema says, so an app schema that does not
     * describe `{"type":"ping"}` is the normal case. Reporting that refusal to
     * `onValidationError` turned every heartbeat into a "the backend broke the
     * contract" alarm — one every 30 s against `tempest-fastapi-sdk` — and the
     * only way out was declaring the ping in the app's schema. A ping the schema
     * does accept is still delivered to `onMessage`, as before.
     *
     * @returns Nothing.
     */
    function ignoreHeartbeatIssues(): void {
        return;
    }

    /**
     * Fingerprint whoever `getPrincipal` says is signed in.
     *
     * @returns The fingerprint, or `null` without `getPrincipal`, for nobody, for
     *   a non-identity value or for a getter that throws.
     */
    function currentOwner(): string | null {
        if (!getPrincipal) return null;
        try {
            return ownerFingerprint("p", getPrincipal());
        } catch {
            return null;
        }
    }

    /**
     * Send everything buffered while the socket was down, oldest first.
     *
     * With `getPrincipal`, a payload buffered under another principal — or by a
     * signed-in user when nobody is signed in now — is dropped instead of sent:
     * the new handshake carries the current session, not the one that queued it.
     */
    function flushOutbox(ws: WebSocket): void {
        const owner = currentOwner();
        while (outbox.length > 0 && ws.readyState === WebSocket.OPEN) {
            const queued = outbox.shift()!;
            if (getPrincipal && queued.owner !== owner) continue;
            ws.send(queued.payload);
        }
    }

    function setStatus(next: WebSocketStatus): void {
        if (status === next) return;
        status = next;
        onStatusChange?.(next);
    }

    function clearPing(): void {
        if (pingTimer) {
            clearInterval(pingTimer);
            pingTimer = null;
        }
    }

    function clearHandshake(): void {
        if (handshakeTimer) {
            clearTimeout(handshakeTimer);
            handshakeTimer = null;
        }
    }

    function clearSilence(): void {
        if (silenceTimer) {
            clearTimeout(silenceTimer);
            silenceTimer = null;
        }
    }

    function startPing(): void {
        if (!pingInterval || pingInterval <= 0) return;
        clearPing();
        pingTimer = setInterval(() => {
            if (socket?.readyState === WebSocket.OPEN) {
                socket.send(pingPayload);
            }
        }, pingInterval);
    }

    /**
     * Restart the silence timer, because something just arrived.
     *
     * Armed off any inbound frame rather than off pongs alone: a busy exchange
     * already proves the link is carrying data, and a protocol whose pings the
     * client never sees would otherwise reconnect in the middle of working
     * traffic.
     */
    function armSilence(): void {
        clearSilence();
        if (closed || silenceWindow <= 0) return;
        silenceTimer = setTimeout(onSilence, silenceWindow);
    }

    /**
     * Treat a socket that went quiet as dead and start reconnecting.
     *
     * Handlers are detached before closing so the synthetic `close` does not also
     * schedule a retry — that would advance the backoff twice for one failure and
     * halve the time the connection is given to recover.
     */
    function onSilence(): void {
        clearSilence();
        if (closed || !socket) return;
        detach(socket);
        socket = null;
        setStatus("closed");
        scheduleReconnect();
    }

    /**
     * Abandon a handshake that never resolved either way.
     *
     * The socket is closed while still `CONNECTING`, which is the one case the
     * console warns about — and the right trade here, because the alternative is
     * deferring the close to an `open` event that by definition is not coming.
     */
    function abandonHandshake(ws: WebSocket): void {
        clearHandshake();
        if (closed || ws.readyState !== WebSocket.CONNECTING) return;
        detach(ws);
        if (socket === ws) socket = null;
        setStatus("closed");
        scheduleReconnect();
    }

    /** Drop every handler and close, so the socket can die without being heard. */
    function detach(ws: WebSocket): void {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        try {
            ws.close();
        } catch {
            /* already unusable — nothing to release and nothing to report */
        }
    }

    /** Stop for good, telling the caller which of the two dead ends it is. */
    function lose(reason: WebSocketLostReason): void {
        clearSilence();
        clearHandshake();
        clearNetworkWait();
        if (reason === "rejected") closed = true;
        setStatus("error");
        if (!everOpened && failOpen) {
            const reject = failOpen;
            failOpen = null;
            settleOpen = null;
            reject(new WebSocketOpenError(`websocket_${reason}`));
        }
        onLost?.(reason);
    }

    /**
     * Queue the next attempt, or wait for the network when there is none.
     *
     * While the browser reports no connectivity the schedule is suspended and the
     * `online` event drives the next attempt instead, so a device in a tunnel
     * does not spend its whole budget before coming out the other side.
     */
    function scheduleReconnect(): void {
        if (closed) return;
        if (retries >= maxRetries) {
            lose("exhausted");
            return;
        }
        const delay = backoffDelay(retries, { initialBackoff, maxBackoff, jitter });
        retries += 1;
        onReconnecting?.(retries, maxRetries);

        if (waitForOnline && typeof navigator !== "undefined" && navigator.onLine === false) {
            waitForNetwork();
            return;
        }
        retryTimer = setTimeout(connect, delay);
    }

    function waitForNetwork(): void {
        if (onlineListener || typeof window === "undefined") return;
        const listener = (): void => {
            clearNetworkWait();
            if (!closed) connect();
        };
        onlineListener = listener;
        window.addEventListener("online", listener);
    }

    function clearNetworkWait(): void {
        if (!onlineListener || typeof window === "undefined") return;
        window.removeEventListener("online", onlineListener);
        onlineListener = null;
    }

    /**
     * Open a socket, replacing whatever is there.
     *
     * The handshake timer is cleared first because it belongs to the socket
     * being replaced, and it holds a reference to it: left armed, it fires later
     * against a connection nobody is waiting for, clears the *new* socket's
     * timer on its way through, and schedules a retry that drops a connection
     * still in flight. `reconnect()` on a hung socket is the path that reaches
     * it.
     *
     * The message and close handlers act only while `socket` is still the one
     * they were attached to. `close()` lets go of an open socket without
     * detaching it, so the caller still hears that socket's `close`; the event
     * arrives a round trip later, and by then `reconnect()` may have opened the
     * next socket. Unguarded, the late event cleared the new socket's timers,
     * orphaned it by nulling `socket`, and classified the old close code as the
     * live connection's (a `4401` from `close(4401)` fired `onLost("rejected")`
     * on an open connection).
     */
    function connect(): void {
        if (closed) return;
        retryTimer = null;
        clearHandshake();
        if (socket) {
            const previous = socket;
            previous.onmessage = null;
            previous.onclose = null;
            previous.onerror = null;
            if (previous.readyState !== WebSocket.CONNECTING) previous.onopen = null;
            closeSocket(previous);
        }
        setStatus("connecting");

        const ws = new WebSocket(url, protocols);
        socket = ws;

        if (handshakeTimeout > 0) {
            handshakeTimer = setTimeout(() => abandonHandshake(ws), handshakeTimeout);
        }

        ws.onopen = (event) => {
            clearHandshake();
            const recovered = retries > 0;
            retries = 0;
            everOpened = true;
            setStatus("open");
            startPing();
            armSilence();
            flushOutbox(ws);
            if (settleOpen) {
                const resolve = settleOpen;
                settleOpen = null;
                failOpen = null;
                resolve();
            }
            onOpen?.(event);
            if (recovered) onReconnected?.();
        };

        ws.onmessage = (event) => {
            if (socket !== ws) return;
            armSilence();
            const raw = typeof event.data === "string" ? event.data : "";
            const heartbeat = respondToPing && isServerPingFrame(raw);
            const decoded = decodeFrame<T>(raw, "createWebSocket", {
                parser,
                onParseError,
                schema,
                onValidationError: heartbeat ? ignoreHeartbeatIssues : onValidationError,
            });
            const owesPong =
                heartbeat || (respondToPing && decoded.delivered && isServerPing(decoded.data));
            if (owesPong && ws.readyState === WebSocket.OPEN) ws.send(pongPayload);
            if (decoded.delivered) onMessage?.({ data: decoded.data, raw: event });
        };

        ws.onerror = (event) => {
            onError?.(event);
        };

        /**
         * Classify the close before deciding anything.
         *
         * Three outcomes, in order: a refusal never gets better by trying again;
         * a died-in-flight or temporarily-unavailable close is retried; an
         * ordinary goodbye (a clean 1000) is the session ending on purpose and
         * deserves no error. The one exception is a goodbye on a socket that
         * never opened — the server hung up during the handshake, which the
         * caller awaiting `opened` has to hear about.
         *
         * A socket the controller already let go of only reports its close.
         */
        ws.onclose = (event) => {
            if (socket !== ws) {
                onClose?.(event);
                return;
            }
            clearHandshake();
            clearPing();
            clearSilence();
            onClose?.(event);
            socket = null;
            setStatus("closed");
            if (closed) return;
            if (isRejectionCloseCode(event.code)) {
                lose("rejected");
                return;
            }
            if (shouldRetryClose(event.code, event.wasClean)) {
                scheduleReconnect();
                return;
            }
            if (!everOpened) lose("rejected");
        };
    }

    function send(payload: string | Blob | BufferSource): boolean {
        if (socket?.readyState === WebSocket.OPEN) {
            socket.send(payload);
            return true;
        }
        if (!queueWhileClosed || closed) return false;
        if (outbox.length >= maxQueuedMessages) outbox.shift();
        outbox.push({ payload, owner: currentOwner() });
        return true;
    }

    function close(code?: number, reason?: string): void {
        closed = true;
        if (retryTimer) {
            clearTimeout(retryTimer);
            retryTimer = null;
        }
        clearPing();
        clearHandshake();
        clearSilence();
        clearNetworkWait();
        retries = 0;
        outbox.length = 0;
        if (failOpen) {
            const reject = failOpen;
            failOpen = null;
            settleOpen = null;
            reject(new WebSocketOpenError("websocket_closed"));
        }
        if (socket) {
            setStatus("closing");
            closeSocket(socket, code, reason);
            socket = null;
        }
        setStatus("closed");
    }

    /**
     * Close a socket without the "closed before the connection is established"
     * console warning.
     *
     * A socket still in `CONNECTING` cannot be closed cleanly — the browser
     * logs that warning on every attempt. React's StrictMode mounts, unmounts
     * and remounts each component in development, so the first socket is
     * always torn down mid-handshake and the message shows up in every dev
     * session of every app using the hook. Deferring the close to `onopen`
     * costs one round trip and keeps the console usable.
     */
    function closeSocket(ws: WebSocket, code?: number, reason?: string): void {
        if (ws.readyState === WebSocket.CONNECTING) {
            ws.onopen = () => ws.close(code, reason);
            ws.onmessage = null;
            ws.onerror = null;
            ws.onclose = null;
            return;
        }
        ws.close(code, reason);
    }

    function reconnect(): void {
        if (retryTimer) {
            clearTimeout(retryTimer);
            retryTimer = null;
        }
        clearNetworkWait();
        retries = 0;
        closed = false;
        connect();
    }

    function setSilenceTimeout(ms: number): void {
        silenceWindow = Number.isFinite(ms) && ms > 0 ? ms : 0;
        if (socket?.readyState === WebSocket.OPEN) armSilence();
        else clearSilence();
    }

    connect();

    return {
        send,
        close,
        reconnect,
        setSilenceTimeout,
        opened,
        get status() {
            return status;
        },
    };
}
