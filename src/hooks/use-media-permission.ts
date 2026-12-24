import { useCallback, useEffect, useState } from "react";

import { browserPermissionDriver } from "./permission-driver";
import type { PermissionPromptSetting } from "./permission-gate";
import { usePermissionGate } from "./use-permission-gate";

/** Which capture permission to observe. */
export type MediaPermissionName = "microphone" | "camera";

/**
 * Permission state, including the two cases the browser prompt cannot tell you
 * apart on its own.
 *
 * - `"unknown"` — the Permissions API is unavailable (Safari does not report
 *   `microphone`), so the only way to learn the answer is to ask for the device.
 * - `"prompt"` — never asked. Asking now shows the browser prompt.
 * - `"granted"` / `"denied"` — settled. `"denied"` is **sticky**: calling
 *   `getUserMedia` again does not re-prompt, it rejects immediately.
 */
export type MediaPermissionState = "unknown" | "prompt" | "granted" | "denied";

/** Options for {@link useMediaPermission}. */
export interface UseMediaPermissionOptions {
    /**
     * Make `request()` explain first, in a `PermissionPrompt`, and only then show the
     * browser's prompt: `true` for the default texts, or the prompt's options. Needs
     * a `ModalsProvider` above. "Agora não" never reaches the browser and leaves the
     * state as it was. Default: off, `request()` shows the browser's prompt right
     * away.
     */
    prompt?: PermissionPromptSetting;
}

/** Value returned by {@link useMediaPermission}. */
export interface UseMediaPermissionResult {
    /** Current state. Updates live when the user changes it in browser settings. */
    state: MediaPermissionState;
    /** Whether the Permissions API could answer at all. */
    supported: boolean;
    /** Re-read the permission. Rarely needed — the hook subscribes to changes. */
    refresh: () => void;
    /**
     * Ask for the permission, and resolve with the new state. Call it from a click.
     *
     * It opens the device and stops it at once, so the indicator light goes off; the
     * app opens its own stream afterwards. Rejects with the `getUserMedia` error
     * when the reason is not a refusal: no device, or a device in use.
     */
    request: () => Promise<MediaPermissionState>;
}

/**
 * Read a capture permission **without triggering the prompt**.
 *
 * This is the piece that makes a good permission flow possible. `getUserMedia` is
 * the only way to *get* a device, but calling it is also the only way to *ask*, and
 * a prompt fired on page load — before the user has pressed anything — is the
 * single most reliable way to earn a permanent "Block". Reading the state first
 * lets a page explain why it needs the microphone, and only then ask.
 *
 * It also separates "never asked" from "denied", which matters because they need
 * opposite UI: `"prompt"` gets a button, `"denied"` gets instructions for the
 * browser's site settings, since no amount of clicking will re-prompt.
 *
 * Safari does not expose `microphone` to the Permissions API and throws on the
 * query, which surfaces as `state: "unknown"` and `supported: false` — treat that
 * as "you will have to ask to find out", not as an error.
 *
 * `request()` asks when the person is ready; nothing else in the hook does. With
 * `prompt`, it explains first in a `PermissionPrompt`.
 *
 * @param name - Which permission to observe.
 * @param options - See {@link UseMediaPermissionOptions}.
 * @returns The live state, whether it could be read, `refresh()` and `request()`.
 * @throws {MissingProviderError} When `prompt` is on outside a `ModalsProvider`.
 *
 * @example
 * const { state, request } = useMediaPermission("microphone", { prompt: true });
 * if (state === "denied") return <p>Libere o microfone nas configurações do site.</p>;
 * if (state === "granted") return <button onClick={start}>Gravar</button>;
 * return <button onClick={() => void request()}>Liberar microfone</button>;
 */
export function useMediaPermission(
    name: MediaPermissionName,
    options: UseMediaPermissionOptions = {},
): UseMediaPermissionResult {
    const gate = usePermissionGate(options.prompt, "useMediaPermission");
    const [state, setState] = useState<MediaPermissionState>("unknown");
    const [supported, setSupported] = useState(false);
    const [token, setToken] = useState(0);

    const refresh = useCallback(() => setToken((value) => value + 1), []);

    const request = useCallback(async (): Promise<MediaPermissionState> => {
        try {
            return await (gate ? gate(name) : browserPermissionDriver(name).request());
        } finally {
            refresh();
        }
    }, [name, gate, refresh]);

    useEffect(() => {
        let cancelled = false;
        let status: PermissionStatus | null = null;
        const onChange = (): void => {
            if (!cancelled && status) setState(status.state as MediaPermissionState);
        };

        async function read(): Promise<void> {
            if (typeof navigator === "undefined" || !navigator.permissions?.query) {
                if (!cancelled) {
                    setSupported(false);
                    setState("unknown");
                }
                return;
            }
            try {
                status = await navigator.permissions.query({
                    name: name as PermissionName,
                });
                if (cancelled) return;
                setSupported(true);
                setState(status.state as MediaPermissionState);
                status.addEventListener("change", onChange);
            } catch {
                if (!cancelled) {
                    setSupported(false);
                    setState("unknown");
                }
            }
        }

        void read();

        return () => {
            cancelled = true;
            status?.removeEventListener("change", onChange);
        };
    }, [name, token]);

    return { state, supported, refresh, request };
}
