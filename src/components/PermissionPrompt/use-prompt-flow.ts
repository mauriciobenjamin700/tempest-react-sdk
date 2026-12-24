import { useCallback, useEffect, useRef, useState } from "react";

import {
    browserPermissionDriver,
    isPermissionSupported,
    type PermissionDriver,
    type PermissionKind,
    type PermissionStatus,
} from "@/hooks/permission-driver";
import type { PermissionPromptOutcome } from "@/hooks/permission-gate";
import { useLatestRef } from "@/hooks/use-latest-ref";
import { isDevBuild } from "@/utils/dev-mode";

/**
 * Where a prompt cycle is. Nothing is on screen while `"hidden"`, which covers
 * both a closed prompt and one still reading the status.
 */
export type PromptPhase = "hidden" | "ask" | "requesting" | "blocked" | "unsupported";

/**
 * How often the status is read again while the browser's prompt is up. Safari fires
 * no `change` (WebKit bug 259432) and answering its prompt need not move the focus.
 */
const REQUESTING_POLL_MS = 500;

/** What {@link usePromptFlow} needs, straight from the component's props. */
export interface PromptFlowParams {
    permission: PermissionKind;
    open: boolean;
    driver: PermissionDriver | undefined;
    onResult: ((status: PermissionStatus, outcome: PermissionPromptOutcome) => void) | undefined;
    onError: ((error: Error) => void) | undefined;
    onClose: () => void;
}

/** The phase to render and what its buttons do. */
export interface PromptFlow {
    phase: PromptPhase;
    /** Ask the browser. Call it straight from the click. */
    allow: () => void;
    /** End the cycle without asking the browser. */
    dismiss: () => void;
    /** Read the status again. */
    recheck: () => void;
}

/** One opening of the prompt, from the first read to the one result it reports. */
interface PromptCycle {
    driver: PermissionDriver;
    status: PermissionStatus;
    requesting: boolean;
    settled: boolean;
    reads: number;
}

/**
 * The state machine of `PermissionPrompt`.
 *
 * Opening reads the status: granted ends the cycle at once (`"already"`), denied
 * shows the blocked variant, anything else the soft ask. Only `allow` reaches the
 * browser. While the prompt is up, a `change` event, the tab becoming visible or
 * the window regaining focus read the status again: `visibilitychange` alone would
 * miss a permission changed in the browser's own popup, which never hides the tab,
 * and Safari never fires `change` (WebKit bug 259432). A grant found that way ends
 * the cycle, also while a request is pending: a geolocation request only answers
 * with the first fix, long after the person said yes. That case also polls, so the
 * prompt does not stay over the app in a browser that announces nothing.
 *
 * Each cycle reports exactly once and then calls `onClose`. Callbacks are read
 * from the latest render and `driver` when the cycle starts, so inline handlers do
 * not restart it.
 *
 * @param params - See {@link PromptFlowParams}.
 * @returns The phase and the three actions.
 */
export function usePromptFlow({ permission, open, ...rest }: PromptFlowParams): PromptFlow {
    const [phase, setPhase] = useState<PromptPhase>("hidden");
    const latest = useLatestRef(rest);
    const current = useRef<PromptCycle | null>(null);

    const settle = useCallback(
        (cycle: PromptCycle, report: () => void): void => {
            if (cycle.settled) return;
            cycle.settled = true;
            setPhase("hidden");
            report();
            latest.current.onClose();
        },
        [latest],
    );

    const finish = useCallback(
        (cycle: PromptCycle, status: PermissionStatus, outcome: PermissionPromptOutcome): void =>
            settle(cycle, () => latest.current.onResult?.(status, outcome)),
        [settle, latest],
    );

    const fail = useCallback(
        (cycle: PromptCycle, reason: unknown): void =>
            settle(cycle, () => {
                const error = reason instanceof Error ? reason : new Error(String(reason));
                if (latest.current.onError) latest.current.onError(error);
                else if (isDevBuild()) {
                    console.warn("[PermissionPrompt] could not read or ask the permission", error);
                }
            }),
        [settle, latest],
    );

    const read = useCallback(
        async (cycle: PromptCycle, first: boolean): Promise<void> => {
            const id = ++cycle.reads;
            try {
                const status = await cycle.driver.get();
                if (cycle.settled || id !== cycle.reads) return;
                if (status === "granted") {
                    finish(
                        cycle,
                        status,
                        first ? "already" : cycle.requesting ? "system" : "settings",
                    );
                    return;
                }
                if (cycle.requesting) return;
                cycle.status = status;
                setPhase(status === "denied" ? "blocked" : "ask");
            } catch (error) {
                if (id === cycle.reads) fail(cycle, error);
            }
        },
        [finish, fail],
    );

    useEffect(() => {
        if (!open) return;
        const { driver } = latest.current;
        const cycle: PromptCycle = {
            driver: driver ?? browserPermissionDriver(permission),
            status: "unknown",
            requesting: false,
            settled: false,
            reads: 0,
        };
        current.current = cycle;

        if (!driver && !isPermissionSupported(permission)) {
            setPhase("unsupported");
            return () => {
                cycle.settled = true;
                setPhase("hidden");
            };
        }

        const reread = (): void => void read(cycle, false);
        const onVisibility = (): void => {
            if (document.visibilityState === "visible") reread();
        };
        void read(cycle, true);
        const unsubscribe = cycle.driver.subscribe?.(reread);
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("focus", reread);
        return () => {
            cycle.settled = true;
            setPhase("hidden");
            unsubscribe?.();
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("focus", reread);
        };
    }, [open, permission, latest, read]);

    useEffect(() => {
        const cycle = current.current;
        if (phase !== "requesting" || !cycle) return;
        const timer = setInterval(() => void read(cycle, false), REQUESTING_POLL_MS);
        return () => clearInterval(timer);
    }, [phase, read]);

    const allow = useCallback((): void => {
        const cycle = current.current;
        if (!cycle || cycle.requesting) return;
        cycle.requesting = true;
        setPhase("requesting");
        const ask = async (): Promise<void> => {
            try {
                finish(cycle, await cycle.driver.request(), "system");
            } catch (error) {
                fail(cycle, error);
            }
        };
        void ask();
    }, [finish, fail]);

    const dismiss = useCallback((): void => {
        const cycle = current.current;
        if (cycle && !cycle.requesting) finish(cycle, cycle.status, "dismissed");
    }, [finish]);

    const recheck = useCallback((): void => {
        if (current.current) void read(current.current, false);
    }, [read]);

    return { phase, allow, dismiss, recheck };
}
