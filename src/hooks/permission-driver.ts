/**
 * Browser permissions handled by `usePermissionStatus`, `PermissionPage` and
 * `PermissionPrompt`.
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

/** The live object the Permissions API answers a query with. */
export type BrowserPermissionStatus = Awaited<ReturnType<Permissions["query"]>>;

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
export const GEOLOCATION_TIMEOUT_MS = 30_000;

/**
 * Whether the browser exposes the API that asks for `kind`.
 *
 * @param kind - The permission.
 * @returns `true` when a request can reach the browser prompt.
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
export async function readPermission(kind: PermissionKind): Promise<PermissionRead> {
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
export function isRefusal(error: unknown): boolean {
    const name = (error as { name?: unknown } | null)?.name;
    return name === "NotAllowedError" || name === "SecurityError";
}

/**
 * Where the permission stands after a position read: only `PERMISSION_DENIED`
 * refuses it, since an unavailable fix or a timeout only happen after the grant.
 *
 * @param error - The read's error, or `null` for a reading.
 * @returns `"denied"` or `"granted"`.
 */
export function fromPositionError(error: GeolocationPositionError | null): PermissionStatus {
    return error?.code === 1 ? "denied" : "granted";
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
                (error) => resolve(fromPositionError(error)),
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
 * Settle a refusal: Chrome and Firefox reject a **dismissed** prompt with the same
 * error as a block, but leave the query at `"prompt"`. Only a query that says
 * `"denied"`, or no query at all, keeps the refusal a block.
 *
 * @param kind - The permission.
 * @param answer - What the request answered.
 * @returns `"prompt"` when the person can be asked again, `answer` otherwise.
 */
export async function settleRefusal(
    kind: PermissionKind,
    answer: PermissionStatus,
): Promise<PermissionStatus> {
    if (answer !== "denied") return answer;
    return (await readPermission(kind)).status === "prompt" ? "prompt" : "denied";
}

/**
 * Ask the browser and report where the permission stands afterwards.
 *
 * @param kind - The permission.
 * @returns The status, with a dismissed prompt reported as `"prompt"`.
 * @throws The `getUserMedia` error when it is not a refusal (no device, device in use).
 */
export async function requestPermission(kind: PermissionKind): Promise<PermissionStatus> {
    return settleRefusal(kind, await askBrowser(kind));
}

/**
 * How to read and request one permission.
 *
 * `PermissionPrompt` builds one per {@link PermissionKind} from the browser APIs.
 * Pass your own as `driver` to run a step before the browser's prompt, or to show
 * the prompt in a demo or a test without touching a real permission.
 */
export interface PermissionDriver {
    /** Read the permission. Must not prompt. */
    get: () => Promise<PermissionStatus>;
    /**
     * Show the browser's prompt and resolve with its answer. Called straight from
     * the click on "Permitir", so the browser still sees the user gesture.
     */
    request: () => Promise<PermissionStatus>;
    /**
     * Report changes made in the browser's site settings, if they can be known.
     *
     * @param onChange - Called when the status may have changed.
     * @returns Unsubscribe.
     */
    subscribe?: (onChange: () => void) => () => void;
}

/**
 * Follow the Permissions API `change` event of one permission.
 *
 * @param kind - The permission.
 * @param onChange - Called on each change.
 * @returns Unsubscribe, safe to call before the query answered.
 */
function followPermission(kind: PermissionKind, onChange: () => void): () => void {
    let handle: BrowserPermissionStatus | null = null;
    let done = false;
    void queryHandle(kind).then((answer) => {
        if (done) return;
        handle = answer;
        handle?.addEventListener("change", onChange);
    });
    return () => {
        done = true;
        handle?.removeEventListener("change", onChange);
    };
}

/**
 * The driver over the browser's own APIs.
 *
 * @param kind - The permission.
 * @returns A driver that reads through the Permissions API and asks through the
 *   API that needs the permission.
 */
export function browserPermissionDriver(kind: PermissionKind): PermissionDriver {
    return {
        get: async () => (await readPermission(kind)).status,
        request: () => requestPermission(kind),
        subscribe: (onChange) => followPermission(kind, onChange),
    };
}
