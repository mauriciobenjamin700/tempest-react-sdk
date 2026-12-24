import type { PermissionAsk } from "./permission-gate";

/**
 * Open a capture stream, through the pre-permission prompt when there is one.
 *
 * A stream opened after the caller is gone is still returned: the caller stops it,
 * with a prompt or without.
 *
 * @param kind - `"camera"` or `"microphone"`.
 * @param ask - Shows the prompt, or `null` to go straight to the browser.
 * @param open - The `getUserMedia` call.
 * @param isGone - Whether the caller stopped caring.
 * @returns The stream.
 * @throws What `open` rejected with, or `NotAllowedError` when the prompt was
 *   dismissed.
 */
export async function openCapture(
    kind: "camera" | "microphone",
    ask: PermissionAsk | null,
    open: () => Promise<MediaStream>,
    isGone: () => boolean,
): Promise<MediaStream> {
    if (!ask) return open();
    const { openThroughPrompt } = await import("./permission-capture");
    return openThroughPrompt(kind, ask, open, isGone);
}
