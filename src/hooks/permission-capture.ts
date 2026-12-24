import {
    browserPermissionDriver,
    isRefusal,
    settleRefusal,
    type PermissionDriver,
    type PermissionStatus,
} from "./permission-driver";
import type { PermissionAsk } from "./permission-gate";

/**
 * A driver whose request **is** the caller's own `getUserMedia` call.
 *
 * Asking with a throwaway stream and opening the real one afterwards would open
 * the device twice, and a browser that asks on every call would prompt twice.
 *
 * @param kind - `"camera"` or `"microphone"`.
 * @param open - Opens the stream the caller wants to keep.
 * @param isGone - Whether the caller stopped caring. The prompt outlives the
 *   component that asked: answered after that, it asks with the throwaway stream
 *   instead of opening one nobody would stop.
 * @returns The driver.
 */
function captureDriver(
    kind: "camera" | "microphone",
    open: () => Promise<MediaStream>,
    isGone: () => boolean,
): PermissionDriver {
    const browser = browserPermissionDriver(kind);
    return {
        ...browser,
        request: async () => {
            if (isGone()) return browser.request();
            try {
                await open();
                return "granted";
            } catch (error) {
                if (!isRefusal(error)) throw error;
                return settleRefusal(kind, "denied");
            }
        },
    };
}

/**
 * Open a capture stream through the pre-permission prompt.
 *
 * "Agora não" rejects with the `NotAllowedError` a browser gives for a dismissed
 * prompt, so the caller classifies both the same way.
 *
 * Internal, and loaded by `openCapture` with `import()`, so an app that never passes
 * `prompt` does not carry it.
 *
 * @param kind - `"camera"` or `"microphone"`.
 * @param ask - Shows the prompt.
 * @param open - The `getUserMedia` call.
 * @param isGone - Whether the caller stopped caring.
 * @returns The stream.
 * @throws What `open` rejected with, or `NotAllowedError` when the prompt was
 *   dismissed.
 */
export async function openThroughPrompt(
    kind: "camera" | "microphone",
    ask: PermissionAsk,
    open: () => Promise<MediaStream>,
    isGone: () => boolean,
): Promise<MediaStream> {
    const kept: { stream: Promise<MediaStream> | null } = { stream: null };
    const driver = captureDriver(kind, () => (kept.stream = open()), isGone);
    let answer: PermissionStatus = "unknown";
    try {
        answer = await ask(kind, { driver });
    } catch (error) {
        if (!kept.stream) throw error;
    }
    if (kept.stream) return kept.stream;
    if (answer !== "granted" || isGone()) {
        throw new DOMException("The permission prompt was dismissed.", "NotAllowedError");
    }
    return open();
}
