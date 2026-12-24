import { useCallback, useEffect, useRef, useState } from "react";

import {
    isPermissionSupported,
    readPermission,
    requestPermission,
    type BrowserPermissionStatus,
    type PermissionKind,
    type PermissionStatus,
} from "./permission-driver";

export type { PermissionKind, PermissionStatus } from "./permission-driver";

/** Value returned by {@link usePermissionStatus}. Same shape as the React Native SDK's, plus `supported` and `isRequesting`. */
export interface PermissionState {
    /** Current status. Follows changes made in the browser's site settings. */
    status: PermissionStatus;
    /** `false` once the permission is `"denied"`: the browser will not prompt again. */
    canAskAgain: boolean;
    /** Shorthand for `status === "granted"`. */
    granted: boolean;
    /**
     * Whether this browser can ask for the permission at all: `getUserMedia` for
     * camera and microphone (absent outside HTTPS), `navigator.geolocation`, or the
     * `Notification` API (absent on iOS outside an installed web app).
     */
    supported: boolean;
    /** `true` until the first read settles. Later re-reads never flip it back. */
    isLoading: boolean;
    /** `true` while {@link PermissionState.request} waits for the browser prompt. */
    isRequesting: boolean;
    /** Why the last request failed for a reason other than a refusal (no device, device in use). */
    error: Error | null;
    /** Re-read the status and clear `error`. Resolves with the new status. */
    refresh: () => Promise<PermissionStatus>;
    /**
     * Ask the browser. Resolves with the new status; a no-op resolving the current
     * status when `supported` is `false`.
     */
    request: () => Promise<PermissionStatus>;
}

/**
 * Read, follow and request a browser permission: `camera`, `microphone`,
 * `geolocation` (or `location`) and `notifications`.
 *
 * Reading never prompts. The status follows the Permissions API `change` event
 * and is re-read whenever the tab becomes visible again, because Safari supports
 * `onchange` but never fires it (WebKit bug 259432) — the same re-check the
 * React Native SDK does when the app returns to the foreground. Both listeners
 * are removed on unmount and when `permission` changes.
 *
 * Support of the Permissions API names, from `@mdn/browser-compat-data` 8.1.14
 * (17/12/2026), and measured in Chromium 159 with Playwright:
 *
 * | name            | Chrome | Firefox | Safari |
 * | --------------- | ------ | ------- | ------ |
 * | `camera`        | 64     | 132     | 16     |
 * | `microphone`    | 64     | 132     | 16     |
 * | `geolocation`   | 43     | 46      | 16     |
 * | `notifications` | 43     | 46      | 16.4   |
 *
 * Older versions throw on the query, which reads as `"unknown"`. Chromium throws
 * `TypeError` on `"location"`, so that alias is translated before querying.
 *
 * Two corrections over what the browser reports:
 *
 * - A refused request is re-read: Chrome and Firefox reject a **dismissed**
 *   camera prompt with the same `NotAllowedError` as a block, but leave the query
 *   at `"prompt"`. Only a query that says `"denied"` (or no query at all) makes
 *   the status `"denied"`.
 * - Once a request succeeds, a later re-read only overrides it with `"denied"`.
 *   A browser that asks on every visit can report `"prompt"` again while the
 *   grant still holds for this page, and the gate must not close on it. For
 *   the same reason a request's answer wins over a re-read started while the
 *   prompt was open.
 *
 * Changing `permission` resets the status to `"unknown"` and `isLoading` to
 * `true` until the new name is read, so a gate never keeps showing what the
 * previous permission granted. A `refresh()` or `request()` that settles after
 * `permission` changed, or after a newer read started, leaves the state alone.
 *
 * @param permission - Which permission to follow.
 * @returns The live state plus `refresh()` and `request()`.
 *
 * @example
 * const camera = usePermissionStatus("camera");
 * if (camera.status === "denied") return <p>Libere a câmera nas configurações do site.</p>;
 * return <button onClick={() => void camera.request()}>Usar câmera</button>;
 */
export function usePermissionStatus(permission: PermissionKind): PermissionState {
    const [status, setStatus] = useState<PermissionStatus>("unknown");
    const [isLoading, setIsLoading] = useState(true);
    const [isRequesting, setIsRequesting] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    const grantedByRequest = useRef(false);
    const readId = useRef(0);
    const activePermission = useRef(permission);

    const apply = useCallback((next: PermissionStatus): PermissionStatus => {
        const kept = grantedByRequest.current && next !== "denied" ? "granted" : next;
        if (kept !== "granted") grantedByRequest.current = false;
        setStatus(kept);
        return kept;
    }, []);

    const refresh = useCallback(async (): Promise<PermissionStatus> => {
        const id = ++readId.current;
        const read = await readPermission(permission);
        if (id !== readId.current || activePermission.current !== permission) {
            return read.status;
        }
        setError(null);
        setIsLoading(false);
        return apply(read.status);
    }, [permission, apply]);

    const request = useCallback(async (): Promise<PermissionStatus> => {
        if (!isPermissionSupported(permission)) return status;
        setIsRequesting(true);
        setError(null);
        try {
            const next = await requestPermission(permission);
            if (activePermission.current !== permission) return next;
            readId.current++;
            grantedByRequest.current = next === "granted";
            setStatus(next);
            return next;
        } catch (caught) {
            const id = ++readId.current;
            const read = await readPermission(permission);
            if (activePermission.current !== permission) return read.status;
            setError(caught instanceof Error ? caught : new Error(String(caught)));
            return id === readId.current ? apply(read.status) : read.status;
        } finally {
            setIsRequesting(false);
            if (activePermission.current === permission) setIsLoading(false);
        }
    }, [permission, status, apply]);

    useEffect(() => {
        let cancelled = false;
        let handle: BrowserPermissionStatus | null = null;
        activePermission.current = permission;
        grantedByRequest.current = false;
        setStatus("unknown");
        setIsLoading(true);
        setError(null);

        const reread = (): void => {
            const id = ++readId.current;
            void readPermission(permission).then((read) => {
                if (!cancelled && id === readId.current) apply(read.status);
            });
        };
        const onVisibility = (): void => {
            if (document.visibilityState === "visible") reread();
        };

        const id = ++readId.current;
        void readPermission(permission).then((read) => {
            if (cancelled) return;
            handle = read.handle;
            handle?.addEventListener("change", reread);
            if (id === readId.current) apply(read.status);
            setIsLoading(false);
        });
        document.addEventListener("visibilitychange", onVisibility);

        return () => {
            cancelled = true;
            handle?.removeEventListener("change", reread);
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, [permission, apply]);

    return {
        status,
        canAskAgain: status !== "denied",
        granted: status === "granted",
        supported: isPermissionSupported(permission),
        isLoading,
        isRequesting,
        error,
        refresh,
        request,
    };
}
