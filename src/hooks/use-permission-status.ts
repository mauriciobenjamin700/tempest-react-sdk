import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Browser permissions handled by {@link usePermissionStatus} and `PermissionPage`.
 *
 * `"geolocation"` is the Web name; `"location"` is the name the React Native SDK
 * uses for the same permission, accepted here so a screen shared between the two
 * SDKs compiles unchanged. Both read and request the same thing.
 */
export type PermissionKind = "camera" | "microphone" | "geolocation" | "location" | "notifications";

/**
 * Where a permission stands.
 *
 * - `"prompt"` — never asked, or the last prompt was dismissed. Asking now shows
 *   the browser prompt.
 * - `"granted"` — allowed.
 * - `"denied"` — blocked. **Sticky**: asking again rejects at once without a
 *   prompt, so the only way out is the browser's site settings.
 * - `"unknown"` — the browser cannot tell without asking (no Permissions API, or
 *   it rejects the name). Asking is how to find out.
 *
 * The React Native SDK calls `"prompt"` `"undetermined"` and has no `"unknown"`:
 * its system APIs always answer.
 */
export type PermissionStatus = "prompt" | "granted" | "denied" | "unknown";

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

type BrowserPermissionStatus = Awaited<ReturnType<Permissions["query"]>>;

interface PermissionRead {
    status: PermissionStatus;
    handle: BrowserPermissionStatus | null;
}

const QUERY_NAME: Record<PermissionKind, string> = {
    camera: "camera",
    microphone: "microphone",
    geolocation: "geolocation",
    location: "geolocation",
    notifications: "notifications",
};

/**
 * How long a geolocation request waits for a fix after the permission is given.
 * The spec starts this clock only after the permission check, so it never cuts the
 * prompt short.
 */
const GEOLOCATION_TIMEOUT_MS = 30_000;

/**
 * Whether the browser exposes the API that asks for `kind`.
 *
 * @param kind - The permission.
 * @returns `true` when {@link PermissionState.request} can reach the browser prompt.
 */
export function isPermissionSupported(kind: PermissionKind): boolean {
    if (kind === "notifications") return typeof Notification !== "undefined";
    if (typeof navigator === "undefined") return false;
    if (kind === "geolocation" || kind === "location") return Boolean(navigator.geolocation);
    return typeof navigator.mediaDevices?.getUserMedia === "function";
}

/**
 * Map `Notification.permission` to a {@link PermissionStatus}.
 *
 * @param permission - The browser's value.
 * @returns `"prompt"` for `"default"`, the same value otherwise.
 */
function fromNotificationPermission(permission: NotificationPermission): PermissionStatus {
    return permission === "default" ? "prompt" : permission;
}

/**
 * Query the Permissions API, swallowing the `TypeError` a browser throws for a
 * name it does not know (Firefox before 132 for `camera`/`microphone`).
 *
 * @param kind - The permission.
 * @returns The live `PermissionStatus` object, or `null` when there is no answer.
 */
async function queryHandle(kind: PermissionKind): Promise<BrowserPermissionStatus | null> {
    if (typeof navigator === "undefined" || typeof navigator.permissions?.query !== "function") {
        return null;
    }
    try {
        return await navigator.permissions.query({ name: QUERY_NAME[kind] as PermissionName });
    } catch {
        return null;
    }
}

/**
 * Read the status without prompting.
 *
 * Notifications read `Notification.permission` first: it exists wherever the API
 * does, including Safari before 16 with no Permissions API, while the query only
 * supplies the `change` event. Everything else reads the query, `"unknown"` when
 * it cannot answer.
 *
 * @param kind - The permission.
 * @returns The status and the handle to subscribe to, if any.
 */
async function readPermission(kind: PermissionKind): Promise<PermissionRead> {
    const handle = await queryHandle(kind);
    if (kind === "notifications" && typeof Notification !== "undefined") {
        return { status: fromNotificationPermission(Notification.permission), handle };
    }
    return { status: handle ? (handle.state as PermissionStatus) : "unknown", handle };
}

/**
 * Whether a `getUserMedia` rejection is the person (or a policy) saying no, as
 * opposed to a missing or busy device.
 *
 * @param error - What `getUserMedia` rejected with.
 * @returns `true` for `NotAllowedError` and `SecurityError`.
 */
function isRefusal(error: unknown): boolean {
    const name = (error as { name?: unknown } | null)?.name;
    return name === "NotAllowedError" || name === "SecurityError";
}

/**
 * Ask the browser for the permission, through the call that actually needs it.
 *
 * Camera and microphone open a stream and **stop every track at once**, so the
 * device light goes off and the app opens its own stream when it is ready.
 * Geolocation resolves `"granted"` on a position error other than
 * `PERMISSION_DENIED`: an unavailable fix or a timeout only happen after the
 * permission was given. Notifications accept the callback form of
 * `requestPermission` too, the only one old Safari has.
 *
 * @param kind - The permission.
 * @returns `"granted"`, `"denied"` (refused or dismissed), or `"prompt"` for a
 *   dismissed notification prompt.
 * @throws The `getUserMedia` error when it is not a refusal (no device, device in use).
 */
async function askBrowser(kind: PermissionKind): Promise<PermissionStatus> {
    if (kind === "notifications") {
        const permission = await new Promise<NotificationPermission>((resolve, reject) => {
            const result = Notification.requestPermission(resolve) as
                Promise<NotificationPermission> | undefined;
            result?.then(resolve, reject);
        });
        return fromNotificationPermission(permission);
    }
    if (kind === "geolocation" || kind === "location") {
        return new Promise<PermissionStatus>((resolve) => {
            navigator.geolocation.getCurrentPosition(
                () => resolve("granted"),
                (error) => resolve(error.code === 1 ? "denied" : "granted"),
                { maximumAge: Infinity, timeout: GEOLOCATION_TIMEOUT_MS },
            );
        });
    }
    try {
        const stream = await navigator.mediaDevices.getUserMedia(
            kind === "camera" ? { video: true } : { audio: true },
        );
        stream.getTracks().forEach((track) => track.stop());
        return "granted";
    } catch (error) {
        if (isRefusal(error)) return "denied";
        throw error;
    }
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
            let next = await askBrowser(permission);
            if (next === "denied") {
                const read = await readPermission(permission);
                if (read.status === "prompt") next = "prompt";
            }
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
