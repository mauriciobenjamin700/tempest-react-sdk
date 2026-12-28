export interface RegisterServiceWorkerOptions {
    /** Public URL of the compiled service worker file (e.g. `/sw.js`). */
    url: string;
    /** SW scope (default: SW directory). */
    scope?: string;
    /** Called once the registration is active. */
    onReady?: (registration: ServiceWorkerRegistration) => void;
    /**
     * Called when a new worker has finished installing while another worker
     * still controls the page. The host app typically prompts the user to
     * reload, calls {@link skipWaiting} on the returned worker, and reloads on
     * `controllerchange` — not right after `skipWaiting`, which only posts a
     * message: the reload has to wait until the new worker controls the page.
     *
     * Fires for a worker that was already `waiting` when `register()` resolved
     * — the state a user returning after a deploy actually finds — as well as
     * for one that installs during this session, and at most once per worker.
     */
    onUpdate?: (waiting: ServiceWorker, registration: ServiceWorkerRegistration) => void;
    /** Called on registration failure. */
    onError?: (error: unknown) => void;
    /**
     * When `true`, poll the server for a fresh service worker on an interval
     * (see {@link RegisterServiceWorkerOptions.updateIntervalMs}) and, unless
     * {@link RegisterServiceWorkerOptions.reloadOnActivate} is disabled, reload
     * the page when a new worker replaces the current controller. Mirrors the
     * auto-update behaviour of `vite-plugin-pwa` without depending on it.
     * Default `false`.
     */
    autoUpdate?: boolean;
    /**
     * How often, in ms, to call `registration.update()` while `autoUpdate` is
     * on. Browsers already re-check roughly every 24h; an hourly poll keeps
     * long-lived sessions current without flooding the network. Default
     * `3600000` (1 hour).
     */
    updateIntervalMs?: number;
    /**
     * When `autoUpdate` is on, reload the page once a new worker replaces the
     * controller (`controllerchange`), guarded against reload loops. A first
     * claim on a page that had no controller when the listener was wired does
     * not reload, because the page is already running the current build; a
     * later update in that same session still does. Set to `false` to keep
     * polling but leave the reload to the host app. Default `true`.
     */
    reloadOnActivate?: boolean;
    /**
     * With `autoUpdate` on, decide when a waiting worker is told to activate
     * ({@link skipWaiting}). Return `true` to activate it now, `false` to be
     * asked again later. Asked when the worker is found waiting, after every
     * poll of `updateIntervalMs`, and whenever the page's visibility changes,
     * until it says yes; a throw or rejection counts as `false`. Ignored without
     * `autoUpdate`.
     *
     * Without it, `autoUpdate` only polls and reloads on `controllerchange`, so a
     * deploy reaches the page only when the worker activates itself
     * (`self.skipWaiting()`, the `installPrecache` default). A worker built with
     * `installPrecache({ skipWaiting: false })` stays `waiting` until every
     * window of the app closes, which for an installed PWA can be never.
     * Measured in Chromium 159 (05/12/2026, 1 s poll): after 5 polls the new
     * worker was still `waiting` and the page still on the old one.
     *
     * The worker must handle the `SKIP_WAITING` message
     * (`installSkipWaitingListener` or `installPushHandler`).
     *
     * @example
     * activateWaiting: () => document.visibilityState === "hidden"
     */
    activateWaiting?: (
        waiting: ServiceWorker,
        registration: ServiceWorkerRegistration,
    ) => boolean | Promise<boolean>;
}

const DEFAULT_UPDATE_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Workers already handed to `onUpdate`, so no worker is announced twice.
 *
 * Two paths reach the same waiting worker and both are needed: `updatefound`
 * catches the worker that installs while the tab is open, and the `waiting`
 * read at registration catches the one that installed on an earlier visit. In
 * the session where a deploy lands *and* the tab stays open, both fire for the
 * same worker — without this the app prompts twice.
 *
 * Keyed by worker identity rather than by registration, so a second deploy in
 * the same session still announces: that is a different `ServiceWorker` object.
 * A `WeakSet` because the entry should die with the worker it names.
 */
const announcedWorkers = new WeakSet<ServiceWorker>();

/**
 * Hand a waiting worker to `onUpdate`, at most once per worker.
 *
 * @param worker - The worker that finished installing.
 * @param registration - The registration it belongs to.
 * @param options - The caller's options, whose `onUpdate` is invoked.
 */
function announceUpdate(
    worker: ServiceWorker,
    registration: ServiceWorkerRegistration,
    options: RegisterServiceWorkerOptions,
): void {
    if (announcedWorkers.has(worker)) return;
    announcedWorkers.add(worker);
    options.onUpdate?.(worker, registration);
}

/** Workers already told to activate, so `SKIP_WAITING` is sent once per worker. */
const activatedWorkers = new WeakSet<ServiceWorker>();

/**
 * Ask `activateWaiting` whether a waiting worker may activate now, and send it
 * `SKIP_WAITING` when the answer is yes. Only with `autoUpdate`, a controller
 * (an update, not a first install), a worker still waiting and not told yet.
 *
 * @param worker - The worker that finished installing.
 * @param registration - The registration it belongs to.
 * @param options - The caller's options, whose `activateWaiting` decides.
 */
async function offerActivation(
    worker: ServiceWorker,
    registration: ServiceWorkerRegistration,
    options: RegisterServiceWorkerOptions,
): Promise<void> {
    const decide = options.activateWaiting;
    if (!options.autoUpdate || !decide || activatedWorkers.has(worker)) return;
    let allowed: boolean;
    try {
        allowed = await decide(worker, registration);
    } catch {
        allowed = false;
    }
    if (!allowed || activatedWorkers.has(worker) || worker.state !== "installed") return;
    activatedWorkers.add(worker);
    skipWaiting(worker);
}

/**
 * Announce a worker that reached `installed` while the page has a controller,
 * then offer it activation.
 *
 * Every route that can leave a worker waiting ends here: the `waiting` read
 * right after `register()` resolves, the `installed` transition of a worker
 * seen installing (at registration or through `updatefound`), and the `waiting`
 * read after each `autoUpdate` poll. The installing-at-registration and the
 * post-poll reads cover a worker whose `updatefound` fired before this page
 * held a registration object. In Chromium 159 that window did not open —
 * `register()` queues behind the update job already installing and resolves
 * with the worker in `waiting` — but the spec does not promise it either, and
 * the reads cost nothing.
 *
 * @param worker - The worker that is (or just became) `installed`.
 * @param registration - The registration it belongs to.
 * @param options - The caller's options.
 */
function handleWaiting(
    worker: ServiceWorker,
    registration: ServiceWorkerRegistration,
    options: RegisterServiceWorkerOptions,
): void {
    if (!navigator.serviceWorker.controller) return;
    announceUpdate(worker, registration, options);
    void offerActivation(worker, registration, options);
}

/**
 * Hand a worker seen installing to {@link handleWaiting} once it is `installed`.
 *
 * @param installing - The installing worker.
 * @param registration - The registration it belongs to.
 * @param options - The caller's options.
 */
function watchInstalling(
    installing: ServiceWorker,
    registration: ServiceWorkerRegistration,
    options: RegisterServiceWorkerOptions,
): void {
    installing.addEventListener("statechange", () => {
        if (installing.state === "installed") handleWaiting(installing, registration, options);
    });
}

let controllerReloadWired = false;

/**
 * Reload the page once a new service worker replaces an existing controller.
 *
 * On a first visit `navigator.serviceWorker.controller` is `null`; a worker
 * that calls `clientsClaim()` fires `controllerchange` while the page is
 * already running the current build. Skipping that first claim prevents a
 * spurious reload right after opening the app, while flipping `hasController`
 * ensures a later update in the same long-lived tab still reloads.
 */
function wireControllerReload(): void {
    if (controllerReloadWired) return;
    controllerReloadWired = true;
    let hasController = navigator.serviceWorker.controller !== null;
    let refreshing = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hasController) {
            hasController = true;
            return;
        }
        if (refreshing) return;
        refreshing = true;
        window.location.reload();
    });
}

/**
 * Register a service worker with consistent update-detection wiring.
 *
 * Skips silently when the runtime has no `serviceWorker` support. The host
 * app keeps full control over the SW file — this helper only handles the
 * boilerplate around `register()` and update detection.
 *
 * Two things can mean "an update is ready", and only one of them is an event.
 * `updatefound` covers the worker that installs while this tab is open. The
 * commoner case has no event at all: the user visited after a deploy, the new
 * worker installed and went to `waiting`, they closed the tab, and they are back
 * now. `install` already happened, so nothing fires — which is why `waiting` is
 * read directly once the registration resolves. Both routes go through the same
 * dedupe, so a worker is announced once even when both apply.
 *
 * Neither route fires without `navigator.serviceWorker.controller`: no
 * controller means this is the first install, which is `onReady` territory, not
 * an update the user should be prompted about.
 *
 * With `autoUpdate` enabled it additionally polls `registration.update()` on
 * an interval and (by default) reloads the page when a freshly activated worker
 * takes control — a framework-agnostic equivalent of `vite-plugin-pwa`'s
 * auto-update client, implemented directly on `navigator.serviceWorker`. The
 * reload only follows an activation: a worker that does not call
 * `self.skipWaiting()` itself needs `activateWaiting`, or the deploy waits for
 * every window to close.
 *
 * @returns The registration when it succeeds, or `null` when unsupported.
 */
export async function registerServiceWorker(
    options: RegisterServiceWorkerOptions,
): Promise<ServiceWorkerRegistration | null> {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
        return null;
    }

    try {
        const registration = await navigator.serviceWorker.register(options.url, {
            scope: options.scope,
        });

        if (registration.active) options.onReady?.(registration);

        const readWaiting = (): void => {
            if (registration.waiting) handleWaiting(registration.waiting, registration, options);
        };

        readWaiting();
        if (registration.installing)
            watchInstalling(registration.installing, registration, options);

        registration.addEventListener("updatefound", () => {
            if (registration.installing) {
                watchInstalling(registration.installing, registration, options);
            }
        });

        if (options.autoUpdate) {
            if (options.reloadOnActivate !== false) wireControllerReload();
            const intervalMs = options.updateIntervalMs ?? DEFAULT_UPDATE_INTERVAL_MS;
            window.setInterval(() => {
                void registration.update().then(readWaiting, readWaiting);
            }, intervalMs);
            if (options.activateWaiting) {
                document.addEventListener("visibilitychange", readWaiting);
            }
        }

        return registration;
    } catch (error) {
        options.onError?.(error);
        return null;
    }
}

/**
 * Tell a waiting worker to activate immediately. Pair with `onUpdate` to roll
 * out updates after the user confirms a reload prompt.
 */
export function skipWaiting(worker: ServiceWorker): void {
    worker.postMessage({ type: "SKIP_WAITING" });
}

/**
 * Unregister all registered service workers for this origin.
 *
 * @returns Number of workers that were unregistered.
 */
export async function unregisterAllServiceWorkers(): Promise<number> {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return 0;
    const registrations = await navigator.serviceWorker.getRegistrations();
    let count = 0;
    for (const registration of registrations) {
        const result = await registration.unregister();
        if (result) count += 1;
    }
    return count;
}
