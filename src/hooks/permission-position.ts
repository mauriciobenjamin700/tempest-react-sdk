import {
    browserPermissionDriver,
    fromPositionError,
    GEOLOCATION_TIMEOUT_MS,
    settleRefusal,
    type PermissionDriver,
    type PermissionStatus,
} from "./permission-driver";
import type { BeginPosition } from "./begin-position";
import { askThroughGate, type PermissionPromptGate } from "./permission-gate";

/**
 * Start a reading and wait for its first answer, but not forever.
 *
 * A watch cleared before its first fix never answers, and one with no `timeout` can
 * wait indoors for as long as the person stays there. The prompt closes only when
 * its request settles, so either would leave it over the app.
 *
 * @param begin - Starts the reading.
 * @param signal - Aborted when the caller stops caring.
 * @returns The first answer (`null` for a position), or `"pending"` when the caller
 *   left or nothing came in {@link GEOLOCATION_TIMEOUT_MS}. The reading itself goes on.
 */
async function firstAnswer(
    begin: BeginPosition,
    signal: AbortSignal,
): Promise<GeolocationPositionError | null | "pending"> {
    let giveUp: () => void = () => undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await new Promise<GeolocationPositionError | null | "pending">((resolve) => {
            giveUp = () => resolve("pending");
            timer = setTimeout(giveUp, GEOLOCATION_TIMEOUT_MS);
            signal.addEventListener("abort", giveUp);
            begin(resolve);
        });
    } finally {
        clearTimeout(timer);
        signal.removeEventListener("abort", giveUp);
    }
}

/**
 * Start a position reading through the pre-permission prompt.
 *
 * The prompt's request **is** the caller's own reading: a browser that asks on
 * every call would otherwise prompt twice. The prompt outlives whoever asked, so
 * answered after the caller is gone it asks with a throwaway reading instead of
 * starting one nobody would stop.
 *
 * Internal, and loaded by `beginPosition` with `import()`, so an app that never passes
 * `prompt` does not carry it.
 *
 * @param gate - Shows the prompt.
 * @param begin - Starts the caller's reading.
 * @param signal - Aborted when the caller stops caring.
 * @returns `true` when the person refused and no reading started. `false` when one did
 *   (it reports its own errors) or the caller is gone.
 * @throws What the prompt failed with, when no reading started.
 */
export async function beginThroughPrompt(
    gate: PermissionPromptGate,
    begin: BeginPosition,
    signal: AbortSignal,
): Promise<boolean> {
    let started = false;
    const start: BeginPosition = (settle) => {
        started = true;
        begin(settle);
    };
    const browser = browserPermissionDriver("geolocation");
    const driver: PermissionDriver = {
        ...browser,
        request: async () => {
            if (signal.aborted) return browser.request();
            const answer = await firstAnswer(start, signal);
            if (answer === "pending") return browser.get();
            return settleRefusal("geolocation", fromPositionError(answer));
        },
    };
    let answer: PermissionStatus = "unknown";
    try {
        answer = await askThroughGate(gate, "geolocation", driver);
    } catch (error) {
        if (!started) throw error;
    }
    if (started || signal.aborted) return false;
    if (answer !== "granted") return true;
    start();
    return false;
}
