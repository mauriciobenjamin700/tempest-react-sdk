/**
 * Why {@link WebSocketController.opened} rejected. Also the error's `message`,
 * which is what it was before the class existed:
 *
 * - `websocket_closed`: `close()` was called before the first open.
 * - `websocket_rejected`: the server refused the connection before the first
 *   open, or hung up during the handshake.
 * - `websocket_exhausted`: the retry budget ran out before the first open.
 */
export type WebSocketOpenErrorCode =
    "websocket_closed" | "websocket_rejected" | "websocket_exhausted";

/**
 * What {@link WebSocketController.opened} rejects with when the socket never
 * opened.
 *
 * Branch on `code`. `message` carries the same string, so code that compared
 * `error.message` keeps working. `name` is a literal string: minifiers rename
 * classes.
 *
 * @example
 * ```ts
 * try {
 *     await socket.opened;
 * } catch (error) {
 *     if (error instanceof WebSocketOpenError && error.code === "websocket_rejected") {
 *         showAccessDenied();
 *     }
 * }
 * ```
 */
export class WebSocketOpenError extends Error {
    /** Machine-readable reason; same value as `message`. */
    readonly code: WebSocketOpenErrorCode;

    /**
     * @param code - Why the socket never opened.
     * @param options - Standard error options, e.g. `cause`.
     */
    constructor(code: WebSocketOpenErrorCode, options?: ErrorOptions) {
        super(code, options);
        this.name = "WebSocketOpenError";
        this.code = code;
    }
}
