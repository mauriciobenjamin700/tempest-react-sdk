import { beginPosition } from "@/hooks/begin-position";
import type { PermissionPromptGate } from "@/hooks/permission-gate";
import { haversineKm } from "./distance";
import type { TrackPoint } from "./types";

/**
 * Lifecycle status of a {@link PositionTracker}.
 *
 * `"error"` is not necessarily final: after a `POSITION_UNAVAILABLE` or
 * `TIMEOUT` the watch stays alive and the next reading moves the status back to
 * `"tracking"`. Only `PERMISSION_DENIED` (and a missing Geolocation API) is
 * terminal until `start()` is called again.
 */
export type TrackerStatus = "idle" | "tracking" | "error";

/**
 * `GeolocationPositionError.PERMISSION_DENIED`. Read as a literal because the
 * error objects some environments (and test doubles) hand over do not carry the
 * static constants.
 */
const PERMISSION_DENIED = 1;

/**
 * Normalize an optional numeric reading from `GeolocationCoordinates`.
 *
 * @param value - The raw `speed` or `heading`.
 * @returns The value when it is a finite number, `null` otherwise — browsers
 * report `heading` as `NaN` while stationary.
 */
function finiteOrNull(value: number | null | undefined): number | null {
    return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Options for {@link createPositionTracker}. */
export interface CreatePositionTrackerOptions {
    /**
     * Discard a new sample when it is closer than this (in km) to the last
     * kept point — filters GPS jitter while standing still. Default: `0.005`
     * (5 meters). Pass `0` to keep every sample.
     */
    minDistanceKm?: number;
    /**
     * Cap the retained trajectory to the most recent N points (older points are
     * dropped, but their distance stays counted). Default: `Infinity`.
     */
    maxPoints?: number;
    /** Forwarded to `navigator.geolocation.watchPosition`. */
    positionOptions?: PositionOptions;
    /** Called with the full trajectory each time a point is added. */
    onUpdate?: (points: readonly TrackPoint[]) => void;
    /**
     * Called once for every reading the tracker keeps — after the
     * `minDistanceKm` filter, before `maxPoints` trims anything — with that
     * point. Built for forwarding each position somewhere (a WebSocket, a
     * queue): watching `lastPoint` from React sees only the newest of several
     * readings that land before one render, and the ones in between are lost.
     */
    onPoint?: (point: TrackPoint) => void;
    /**
     * Called on every `GeolocationPositionError`, including each repeated
     * `TIMEOUT` while the status is already `"error"`.
     */
    onError?: (error: GeolocationPositionError) => void;
    /** Called whenever the status changes. */
    onStatusChange?: (status: TrackerStatus) => void;
    /**
     * Explain first, in a `PermissionPrompt`, and only then show the browser's
     * prompt: the `ask` of `usePermissionPrompt`, alone or with the prompt's
     * options (`{ ask, title: "Rastrear a entrega" }`). The status stays `"idle"`
     * until the prompt is answered. "Agora não" never reaches the browser and ends
     * like a refusal, with `lastError.code === 1`. Default: off, the browser's
     * prompt right away.
     */
    prompt?: PermissionPromptGate;
}

/** Imperative controller returned by {@link createPositionTracker}. */
export interface PositionTracker {
    /** Begin watching position. No-op if already tracking. */
    start: () => void;
    /** Stop watching. Retains the recorded trajectory. */
    stop: () => void;
    /** Stop and discard the recorded trajectory. */
    clear: () => void;
    /** Snapshot of the recorded trajectory (newest last). */
    readonly points: readonly TrackPoint[];
    /** Total distance of the recorded trajectory in kilometers. */
    readonly distanceKm: number;
    /** Current tracker status. */
    readonly status: TrackerStatus;
    /**
     * The error behind the current `"error"` status, so a screen can tell a
     * refusal (`code === 1`, terminal) from a lost signal (`2`/`3`, recovers on
     * the next reading). `null` while tracking normally, after a recovery,
     * after `start()`/`stop()`/`clear()`, and when the Geolocation API is
     * missing.
     */
    readonly lastError: GeolocationPositionError | null;
}

/**
 * Record a live GPS trajectory from `navigator.geolocation.watchPosition`.
 * Framework-free — the {@link usePositionTracker} hook wraps this for React.
 *
 * Jitter while stationary is filtered by `minDistanceKm`; distance is
 * accumulated across the *full* run even when `maxPoints` trims the retained
 * array. 100% browser-side: no network, no external service.
 *
 * Error recovery: a `POSITION_UNAVAILABLE` or `TIMEOUT` (a tunnel, an area
 * without signal) sets the status to `"error"` but keeps the watch, and any
 * later reading — even one the jitter filter then discards, since it still
 * proves the signal is back — returns the status to `"tracking"` and clears
 * `lastError`. `PERMISSION_DENIED` is terminal: the browser sends no further
 * readings, so the dead watch is released and `start()` can retry once the
 * user grants access.
 *
 * Each kept point carries `speed` (m/s) and `heading` (degrees) from the
 * reading, `null` when the device reports none or a non-finite value.
 *
 * @param options - Filtering, retention and callbacks.
 * @returns A controller with `start`/`stop`/`clear` and live getters.
 *
 * @example
 * const tracker = createPositionTracker({
 *   minDistanceKm: 0.01,
 *   onUpdate: (pts) => console.log(pts.length, "points"),
 * });
 * tracker.start();
 * // …later
 * tracker.stop();
 * console.log(tracker.distanceKm);
 */
export function createPositionTracker(options: CreatePositionTrackerOptions = {}): PositionTracker {
    const {
        minDistanceKm = 0.005,
        maxPoints = Infinity,
        positionOptions,
        onUpdate,
        onPoint,
        onError,
        onStatusChange,
        prompt,
    } = options;

    let points: TrackPoint[] = [];
    let distanceKm = 0;
    let lastKept: TrackPoint | null = null;
    let watchId: number | null = null;
    let watching = false;
    let asking: AbortController | null = null;
    let status: TrackerStatus = "idle";
    let lastError: GeolocationPositionError | null = null;

    function setStatus(next: TrackerStatus): void {
        if (status === next) return;
        status = next;
        onStatusChange?.(next);
    }

    function releaseWatch(): void {
        watching = false;
        if (watchId !== null && typeof navigator !== "undefined" && navigator.geolocation) {
            navigator.geolocation.clearWatch(watchId);
        }
        watchId = null;
    }

    function handlePosition(position: GeolocationPosition): void {
        if (!watching) return;
        lastError = null;
        setStatus("tracking");

        const point: TrackPoint = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            timestamp: position.timestamp,
            accuracy: position.coords.accuracy,
            speed: finiteOrNull(position.coords.speed),
            heading: finiteOrNull(position.coords.heading),
        };

        if (lastKept) {
            const step = haversineKm(lastKept, point);
            if (step < minDistanceKm) return;
            distanceKm += step;
        }

        lastKept = point;
        onPoint?.(point);
        points.push(point);
        if (points.length > maxPoints) {
            points = points.slice(points.length - maxPoints);
        }
        onUpdate?.(points);
    }

    function report(error: GeolocationPositionError): void {
        lastError = error;
        setStatus("error");
        onError?.(error);
    }

    function handleError(error: GeolocationPositionError): void {
        if (!watching) return;
        if (error.code === PERMISSION_DENIED) releaseWatch();
        report(error);
    }

    function watch(settle?: (error: GeolocationPositionError | null) => void): void {
        watching = true;
        lastError = null;
        setStatus("tracking");
        const id = navigator.geolocation.watchPosition(
            (position) => {
                settle?.(null);
                handlePosition(position);
            },
            (error) => {
                settle?.(error);
                handleError(error);
            },
            positionOptions,
        );
        if (watching) {
            watchId = id;
        } else {
            navigator.geolocation.clearWatch(id);
        }
    }

    async function askThenWatch(gate: PermissionPromptGate): Promise<void> {
        const controller = new AbortController();
        asking = controller;
        const refusal = await beginPosition(gate, watch, controller.signal);
        if (controller.signal.aborted) return;
        asking = null;
        if (refusal) report(refusal);
    }

    function start(): void {
        if (watching || asking !== null) return;
        if (typeof navigator === "undefined" || !navigator.geolocation) {
            setStatus("error");
            return;
        }
        if (prompt) void askThenWatch(prompt);
        else watch();
    }

    function stop(): void {
        asking?.abort();
        asking = null;
        releaseWatch();
        lastError = null;
        setStatus("idle");
    }

    function clear(): void {
        stop();
        points = [];
        distanceKm = 0;
        lastKept = null;
        onUpdate?.(points);
    }

    return {
        start,
        stop,
        clear,
        get points() {
            return points;
        },
        get distanceKm() {
            return distanceKm;
        },
        get status() {
            return status;
        },
        get lastError() {
            return lastError;
        },
    };
}
