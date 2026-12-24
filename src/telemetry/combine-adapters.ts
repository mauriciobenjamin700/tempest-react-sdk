import { isDevBuild } from "../utils/dev-mode";
import type { TelemetryAdapter } from "./types";

/**
 * Report that one adapter failed, without stopping the others.
 *
 * Development builds log it; production stays quiet, because telemetry must not
 * be what breaks the app it observes.
 *
 * @param method - The adapter member that failed.
 * @param error - What it threw or rejected with.
 */
function warnAdapterFailure(method: string, error: unknown): void {
    if (isDevBuild()) console.warn(`[telemetry] an adapter failed in ${method}`, error);
}

/**
 * Run one call on every adapter, isolating each one.
 *
 * @param adapters - The adapters.
 * @param method - The member name, for the warning.
 * @param call - The call to make on one adapter.
 */
function fanOut(
    adapters: readonly TelemetryAdapter[],
    method: string,
    call: (adapter: TelemetryAdapter) => void,
): void {
    for (const adapter of adapters) {
        try {
            call(adapter);
        } catch (error) {
            warnAdapterFailure(method, error);
        }
    }
}

/**
 * Run an optional async member on every adapter in parallel and wait for all of
 * them, whether they resolve, reject or throw synchronously.
 *
 * @param adapters - The adapters.
 * @param method - `init` or `flush`.
 * @returns Resolves once every adapter settled.
 */
async function settleAll(
    adapters: readonly TelemetryAdapter[],
    method: "init" | "flush",
): Promise<void> {
    const results = await Promise.allSettled(
        adapters.map(async (adapter) => {
            await adapter[method]?.();
        }),
    );
    for (const result of results) {
        if (result.status === "rejected") warnAdapterFailure(method, result.reason);
    }
}

/**
 * Join several telemetry adapters into one, for the single `adapter` that
 * {@link TelemetryProvider} takes: errors to your own backend and to Sentry, for
 * example.
 *
 * Every call goes to every adapter, in the order given. An adapter that throws,
 * or whose `init`/`flush` rejects, neither stops the others nor reaches the
 * caller; in development the failure is logged with `console.warn`. `init` and
 * `flush` run in parallel and resolve once every adapter settled.
 *
 * Build it **outside** the component, or memoise it: `TelemetryProvider` flushes
 * the previous adapter and initialises the next one whenever its identity
 * changes.
 *
 * @param adapters - The adapters to fan out to.
 * @returns One adapter that calls them all.
 *
 * @example
 * ```tsx
 * const telemetry = combineTelemetryAdapters(
 *     createAppErrorTelemetryAdapter({ reporter }),
 *     createSentryTelemetryAdapter({ sentry: Sentry }),
 * );
 *
 * <TelemetryProvider adapter={telemetry}>{children}</TelemetryProvider>;
 * ```
 */
export function combineTelemetryAdapters(...adapters: TelemetryAdapter[]): TelemetryAdapter {
    return {
        init: () => settleAll(adapters, "init"),
        identify: (user) => fanOut(adapters, "identify", (adapter) => adapter.identify(user)),
        track: (event) => fanOut(adapters, "track", (adapter) => adapter.track(event)),
        captureException: (error, context) =>
            fanOut(adapters, "captureException", (adapter) =>
                adapter.captureException(error, context),
            ),
        flush: () => settleAll(adapters, "flush"),
    };
}
