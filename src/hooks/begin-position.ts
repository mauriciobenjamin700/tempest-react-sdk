import type { PermissionPromptGate } from "./permission-gate";

/** Starts a reading and reports its first answer: `null`, or the error. */
export type BeginPosition = (settle?: (error: GeolocationPositionError | null) => void) => void;

/**
 * Build the error a refused or failed prompt reports, in the shape the Geolocation
 * API uses, so a screen handles both with the same branch.
 *
 * @param code - `1` for a refusal, `2` when the prompt itself failed.
 * @param message - What happened.
 * @returns The error.
 */
function positionError(code: 1 | 2, message: string): GeolocationPositionError {
    return { code, message, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 };
}

/**
 * Start a position reading through the pre-permission prompt.
 *
 * @param gate - Shows the prompt.
 * @param begin - Starts the caller's reading.
 * @param signal - Aborted when the caller stops caring.
 * @returns The error to report when no reading started: a refusal, or a prompt that
 *   failed. `null` when one did (it reports its own errors) or the caller is gone.
 */
export async function beginPosition(
    gate: PermissionPromptGate,
    begin: BeginPosition,
    signal: AbortSignal,
): Promise<GeolocationPositionError | null> {
    try {
        const { beginThroughPrompt } = await import("./permission-position");
        const refused = await beginThroughPrompt(gate, begin, signal);
        return refused ? positionError(1, "The permission prompt was dismissed.") : null;
    } catch (error) {
        return signal.aborted ? null : positionError(2, String(error));
    }
}
