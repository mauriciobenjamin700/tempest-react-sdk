import { EARTH_RADIUS_KM, haversineKm, toRadians } from "./distance";
import type { RoadFix } from "./map-matching";
import type { Coordinate } from "./types";

const EARTH_RADIUS_M = EARTH_RADIUS_KM * 1000;

/** A fix accepted by {@link rejectTrackOutliers} and {@link prepareTrackForUpload}. */
export interface TrackOutlierPoint extends RoadFix {
    /** Horizontal accuracy radius in metres, when reported by the device. */
    accuracy?: number;
}

/** Options for {@link rejectTrackOutliers}. */
export interface RejectTrackOutliersOptions {
    /**
     * Drop any fix that implies a speed above this cap (m/s) relative to the
     * last kept fix. Default: `60` (216 km/h). Pass `Infinity` to disable.
     */
    maxSpeedMps?: number;
    /**
     * Drop any fix whose reported horizontal `accuracy` exceeds this radius
     * (metres), or is negative / non-finite. Default: `100`. Pass `Infinity`
     * to disable.
     */
    maxAccuracyM?: number;
}

/** Options for {@link trimTrackEnds}. */
export interface TrimTrackEndsOptions {
    /**
     * Remove fixes inside this straight-line radius (metres) of the original
     * start and end of the trace. Using straight-line radius rather than
     * cumulative path length prevents manoeuvres or circling the block from
     * leaking the home or workplace address. Default: `200`.
     */
    trimM?: number;
    /**
     * Also require kept fixes to be at least this many seconds after the first
     * fix and before the last fix, when timestamps are present. Default: `0`.
     */
    trimS?: number;
}

/** Options for {@link prepareTrackForUpload}. */
export interface PrepareTrackOptions extends RejectTrackOutliersOptions, TrimTrackEndsOptions {
    /**
     * Maximum perpendicular error (metres) kept by Douglas–Peucker
     * simplification. Default: `10`. Pass `0` to skip simplification.
     */
    toleranceM?: number;
}

/**
 * Default parameters for trace preparation before batch upload (#667).
 *
 * Chosen by measurement on the Kubicka et al. dataset (100 real drives,
 * 247 251 fixes, Zenodo 57731) via `node scripts/bench-trace-prep.mjs`:
 *
 * - `maxSpeedMps: 60` drops 0.18% of fixes (449 jumps) with 0.00 pp loss in
 *   matched route length (99.30%); stricter caps cut real highway segments
 *   (`50` → 97.11%, `40` → 94.84%, `30` → 85.52%).
 * - `toleranceM: 10` keeps 3.69% of fixes (9 121 / 247 251, 96.31% bandwidth
 *   saved) while matched route length drops only 0.17 pp (99.30% → 99.13%),
 *   extra route rises 0.01 pp (0.79% → 0.80%), and breaks drop 43 → 32.
 * - `trimM: 200` (straight-line radius) leaves 100/100 drives with ≥ 2 fixes
 *   and keeps 93.03% of fixes (vs 95.62% cumulative, which still leaves 2.59 pp
 *   of fixes inside the 200 m circle around the origin or destination).
 * - Kalman filtering is intentionally absent: phase 0 and the Brazil OSM
 *   validation showed it never improves accuracy over raw receiver fixes.
 */
export const TRACE_PREP_DEFAULTS: Readonly<Required<PrepareTrackOptions>> = Object.freeze({
    maxSpeedMps: 60,
    maxAccuracyM: 100,
    toleranceM: 10,
    trimM: 200,
    trimS: 0,
});

function distanceM(a: Coordinate, b: Coordinate): number {
    return haversineKm(a, b) * 1000;
}

function perpendicularDistanceM(point: Coordinate, start: Coordinate, end: Coordinate): number {
    const lat0 = toRadians((start.latitude + end.latitude) / 2);
    const kx = EARTH_RADIUS_M * toRadians(1) * Math.cos(lat0);
    const ky = EARTH_RADIUS_M * toRadians(1);
    const ax = start.longitude * kx;
    const ay = start.latitude * ky;
    const bx = end.longitude * kx;
    const by = end.latitude * ky;
    const px = point.longitude * kx;
    const py = point.latitude * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Drop inaccurate fixes and impossible speed jumps from a recorded trace.
 *
 * Accuracy is checked before accepting the first anchor, so a poor cell-tower
 * fix at the start cannot poison the speed check. Speed is measured against the
 * last kept fix; fixes without timestamps (or with non-increasing timestamps)
 * bypass the speed check while still honouring `maxAccuracyM`.
 *
 * @param points - Recorded fixes in chronological order.
 * @param options - Speed and accuracy caps.
 * @returns A new array containing only the accepted fixes (original objects).
 */
export function rejectTrackOutliers<T extends TrackOutlierPoint>(
    points: readonly T[],
    options: RejectTrackOutliersOptions = {},
): T[] {
    const maxSpeedMps = options.maxSpeedMps ?? TRACE_PREP_DEFAULTS.maxSpeedMps;
    const maxAccuracyM = options.maxAccuracyM ?? TRACE_PREP_DEFAULTS.maxAccuracyM;
    const out: T[] = [];

    for (const point of points) {
        if (
            point.accuracy !== undefined &&
            (!Number.isFinite(point.accuracy) ||
                point.accuracy < 0 ||
                point.accuracy > maxAccuracyM)
        ) {
            continue;
        }
        const prev = out[out.length - 1];
        if (
            prev !== undefined &&
            Number.isFinite(maxSpeedMps) &&
            prev.timestamp !== undefined &&
            point.timestamp !== undefined
        ) {
            const dtS = (point.timestamp - prev.timestamp) / 1000;
            if (dtS > 0 && distanceM(prev, point) / dtS > maxSpeedMps) continue;
        }
        out.push(point);
    }

    return out;
}

/**
 * Simplify a trajectory with iterative Douglas–Peucker in local metres.
 *
 * Keeps the first and last point verbatim and preserves every original object
 * (including `timestamp`, so downstream `matchToRoads` adapts its detour bound
 * to the resulting intervals). Implemented iteratively so very long traces
 * never overflow the call stack.
 *
 * @param points - Recorded fixes in order.
 * @param toleranceM - Maximum allowed perpendicular error in metres. Default `10`.
 * @returns A new array containing the kept fixes in original order.
 */
export function simplifyTrack<T extends Coordinate>(
    points: readonly T[],
    toleranceM: number = TRACE_PREP_DEFAULTS.toleranceM,
): T[] {
    if (toleranceM <= 0 || points.length <= 2) return points.slice();

    const keep = new Uint8Array(points.length);
    keep[0] = 1;
    keep[points.length - 1] = 1;
    const stack: [number, number][] = [[0, points.length - 1]];

    while (stack.length > 0) {
        const pair = stack.pop()!;
        const start = pair[0];
        const end = pair[1];
        let maxDistance = -1;
        let split = -1;
        for (let i = start + 1; i < end; i += 1) {
            const d = perpendicularDistanceM(points[i], points[start], points[end]);
            if (d > maxDistance) {
                maxDistance = d;
                split = i;
            }
        }
        if (maxDistance > toleranceM && split !== -1) {
            keep[split] = 1;
            if (split - start > 1) stack.push([start, split]);
            if (end - split > 1) stack.push([split, end]);
        }
    }

    const out: T[] = [];
    for (let i = 0; i < points.length; i += 1) {
        if (keep[i]) out.push(points[i]);
    }
    return out;
}

/**
 * Trim the start and end of a trace to reduce exposure of origins and
 * destinations (LGPD privacy preprocessing before uploading for aggregation).
 *
 * Distance trimming checks the straight-line radius from the first and last
 * fix so circling a block or exiting a parking lot never slips past the cut.
 * When `trimS > 0` and timestamps are present on the endpoint and candidate
 * fix, the fix must also sit at least `trimS` seconds inside the trace. A
 * trace that shrinks below two fixes returns `[]` rather than leaking a single
 * point.
 *
 * @param points - Recorded fixes in chronological order.
 * @param options - Straight-line radius (`trimM`) and optional duration (`trimS`).
 * @returns The trimmed middle portion, or `[]` when fewer than two fixes remain.
 */
export function trimTrackEnds<T extends RoadFix>(
    points: readonly T[],
    options: TrimTrackEndsOptions = {},
): T[] {
    if (points.length < 2) return [];
    const trimM = Math.max(0, options.trimM ?? TRACE_PREP_DEFAULTS.trimM);
    const trimMs = Math.max(0, options.trimS ?? TRACE_PREP_DEFAULTS.trimS) * 1000;
    const origin = points[0];
    const destination = points[points.length - 1];

    let first = 0;
    while (first < points.length) {
        const candidate = points[first];
        const tooClose = trimM > 0 && distanceM(origin, candidate) < trimM;
        const tooSoon =
            trimMs > 0 &&
            origin.timestamp !== undefined &&
            candidate.timestamp !== undefined &&
            candidate.timestamp - origin.timestamp < trimMs;
        if (!tooClose && !tooSoon) break;
        first += 1;
    }

    let last = points.length - 1;
    while (last >= first) {
        const candidate = points[last];
        const tooClose = trimM > 0 && distanceM(destination, candidate) < trimM;
        const tooLate =
            trimMs > 0 &&
            destination.timestamp !== undefined &&
            candidate.timestamp !== undefined &&
            destination.timestamp - candidate.timestamp < trimMs;
        if (!tooClose && !tooLate) break;
        last -= 1;
    }

    return last - first + 1 >= 2 ? points.slice(first, last + 1) : [];
}

/**
 * Prepare a raw GPS trace for batch upload: drop outliers, trim both ends for
 * privacy, then simplify with Douglas–Peucker.
 *
 * Order matters: outliers run before trimming so a jump at the start cannot
 * anchor the privacy radius somewhere else; trimming runs before
 * simplification so the simplified polyline cannot retain or cross through a
 * trimmed endpoint.
 *
 * @param points - Recorded fixes in chronological order.
 * @param options - Optional overrides for any stage.
 * @returns The cleaned, trimmed, simplified trace (or `[]` if too short).
 */
export function prepareTrackForUpload<T extends TrackOutlierPoint>(
    points: readonly T[],
    options: PrepareTrackOptions = {},
): T[] {
    const clean = rejectTrackOutliers(points, options);
    const trimmed = trimTrackEnds(clean, options);
    if (trimmed.length === 0) return [];
    return simplifyTrack(trimmed, options.toleranceM);
}
