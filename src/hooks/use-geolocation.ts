import { useEffect, useState } from "react";
import { beginPosition } from "./begin-position";
import type { PermissionAsk, PermissionPromptSetting } from "./permission-gate";
import { usePermissionGate } from "./use-permission-gate";

export interface GeolocationState {
    loading: boolean;
    error: GeolocationPositionError | null;
    coords: GeolocationCoordinates | null;
    timestamp: number | null;
}

export interface UseGeolocationOptions extends PositionOptions {
    /** Use `watchPosition` instead of one-shot `getCurrentPosition`. Default: false. */
    watch?: boolean;
    /** Disable the hook without unmounting. Default: false. */
    disabled?: boolean;
    /**
     * Explain first, in a `PermissionPrompt`, and only then show the browser's
     * prompt: `true` for the default texts, or the prompt's options. Needs a
     * `ModalsProvider` above. "Agora não" never reaches the browser and ends like
     * a refusal, with `error.code === 1`. Default: off, the browser's prompt right away.
     */
    prompt?: PermissionPromptSetting;
}

/**
 * React hook around the Geolocation API.
 *
 * The effect depends on the individual `PositionOptions` fields instead of the
 * rest object, which is a new reference on every render and would restart the
 * watch continuously. `exhaustive-deps` is silenced there because those fields
 * are the whole of what the effect reads from it.
 *
 * @param options - Geolocation options plus `watch` and `disabled` switches.
 * @returns The latest position, error and loading state.
 * @throws {MissingProviderError} When `prompt` is on outside a `ModalsProvider`.
 */
export function useGeolocation(options: UseGeolocationOptions = {}): GeolocationState {
    const { watch = false, disabled = false, prompt, ...positionOptions } = options;
    const gate = usePermissionGate(prompt, "useGeolocation");
    const [state, setState] = useState<GeolocationState>({
        loading: !disabled,
        error: null,
        coords: null,
        timestamp: null,
    });

    useEffect(() => {
        if (disabled || typeof navigator === "undefined" || !navigator.geolocation) {
            setState((prev) => ({ ...prev, loading: false }));
            return;
        }

        const controller = new AbortController();
        let watchId: number | null = null;

        const onError = (error: GeolocationPositionError): void => {
            setState((prev) => ({ ...prev, loading: false, error }));
        };
        const begin = (settle?: (error: GeolocationPositionError | null) => void): void => {
            const succeed = (position: GeolocationPosition): void => {
                setState({
                    loading: false,
                    error: null,
                    coords: position.coords,
                    timestamp: position.timestamp,
                });
                settle?.(null);
            };
            const refuse = (error: GeolocationPositionError): void => {
                onError(error);
                settle?.(error);
            };
            if (watch) {
                watchId = navigator.geolocation.watchPosition(succeed, refuse, positionOptions);
            } else {
                navigator.geolocation.getCurrentPosition(succeed, refuse, positionOptions);
            }
        };

        const ask = async (request: PermissionAsk): Promise<void> => {
            const refusal = await beginPosition(request, begin, controller.signal);
            if (refusal) onError(refusal);
        };

        if (gate) void ask(gate);
        else begin();

        return () => {
            controller.abort();
            if (watchId !== null) navigator.geolocation.clearWatch(watchId);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        disabled,
        gate,
        watch,
        positionOptions.enableHighAccuracy,
        positionOptions.maximumAge,
        positionOptions.timeout,
    ]);

    return state;
}
