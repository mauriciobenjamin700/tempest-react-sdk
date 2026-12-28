import { describe, expect, it } from "vitest";
import { haversineKm } from "./distance";
import {
    TRACE_PREP_DEFAULTS,
    prepareTrackForUpload,
    rejectTrackOutliers,
    simplifyTrack,
    trimTrackEnds,
    type TrackOutlierPoint,
} from "./trace-prep";

const LAT0 = -23.5505;
const LON0 = -46.6333;
const M_LAT = 1 / 111_195;
const M_LON = 1 / (111_195 * Math.cos((LAT0 * Math.PI) / 180));

function at(
    eastM: number,
    northM: number,
    timestamp?: number,
    accuracy?: number,
): TrackOutlierPoint {
    return {
        latitude: LAT0 + northM * M_LAT,
        longitude: LON0 + eastM * M_LON,
        ...(timestamp !== undefined ? { timestamp } : {}),
        ...(accuracy !== undefined ? { accuracy } : {}),
    };
}

describe("rejectTrackOutliers", () => {
    it("exposes the measured Kubicka defaults", () => {
        expect(TRACE_PREP_DEFAULTS).toEqual({
            maxSpeedMps: 60,
            maxAccuracyM: 100,
            toleranceM: 10,
            trimM: 200,
            trimS: 0,
        });
    });

    it("drops inaccurate fixes before establishing the speed anchor", () => {
        const points = [
            at(0, 0, 0, 250),
            at(500, 0, 1000, -1),
            at(600, 0, 2000, Number.NaN),
            at(1000, 0, 3000, 15),
            at(1010, 0, 4000, 10),
        ];

        const kept = rejectTrackOutliers(points);
        expect(kept).toEqual([points[3], points[4]]);
    });

    it("drops single-point teleport spikes without losing the recovery fix", () => {
        const points = [at(0, 0, 0), at(15, 0, 1000), at(500, 0, 2000), at(45, 0, 3000)];

        expect(rejectTrackOutliers(points, { maxSpeedMps: 60 })).toEqual([
            points[0],
            points[1],
            points[3],
        ]);
    });

    it("skips the speed check when timestamps are missing or non-increasing", () => {
        const untimed = [at(0, 0), at(1000, 0)];
        expect(rejectTrackOutliers(untimed)).toEqual(untimed);

        const repeated = [at(0, 0, 1000), at(500, 0, 1000), at(600, 0, 900)];
        expect(rejectTrackOutliers(repeated)).toEqual(repeated);
    });

    it("keeps fast fixes when maxSpeedMps is Infinity", () => {
        const points = [at(0, 0, 0), at(1000, 0, 1000)];
        expect(rejectTrackOutliers(points, { maxSpeedMps: Infinity })).toEqual(points);
    });
});

describe("simplifyTrack", () => {
    it("removes collinear intermediate fixes while preserving endpoints and timestamps", () => {
        const points = [
            at(0, 0, 0),
            at(50, 2, 5000),
            at(100, -3, 10000),
            at(150, 4, 15000),
            at(200, 0, 20000),
        ];

        expect(simplifyTrack(points, 10)).toEqual([points[0], points[4]]);
    });

    it("keeps corner fixes that deviate past toleranceM", () => {
        const points = [at(0, 0, 0), at(100, 0, 10000), at(100, 40, 14000), at(200, 40, 24000)];

        expect(simplifyTrack(points, 10)).toEqual(points);
    });

    it("returns a shallow copy when toleranceM <= 0 or trace has <= 2 points", () => {
        const short = [at(0, 0, 0), at(20, 0, 2000)];
        const result = simplifyTrack(short, 10);
        expect(result).toEqual(short);
        expect(result).not.toBe(short);

        const three = [at(0, 0, 0), at(10, 0, 1000), at(20, 0, 2000)];
        expect(simplifyTrack(three, 0)).toEqual(three);
    });

    it("handles coincident endpoints without producing NaN", () => {
        const points = [at(0, 0, 0), at(30, 0, 3000), at(0, 0, 6000)];
        expect(simplifyTrack(points, 10)).toEqual(points);
    });
});

describe("trimTrackEnds", () => {
    it("trims by straight-line radius so circling the origin does not leak it", () => {
        const origin = at(0, 0, 0);
        const loopBack = at(80, 0, 10_000);
        const exitStart = at(220, 0, 20_000);
        const mid = at(500, 0, 30_000);
        const approachEnd = at(780, 0, 40_000);
        const dest = at(1000, 0, 50_000);

        const trimmed = trimTrackEnds(
            [origin, at(150, 0, 5000), loopBack, exitStart, mid, approachEnd, dest],
            { trimM: 200 },
        );

        expect(trimmed).toEqual([exitStart, mid, approachEnd]);
        for (const p of trimmed) {
            expect(haversineKm(origin, p) * 1000).toBeGreaterThanOrEqual(200);
            expect(haversineKm(dest, p) * 1000).toBeGreaterThanOrEqual(200);
        }
    });

    it("also enforces trimS when timestamps are present", () => {
        const points = [
            at(0, 0, 0),
            at(250, 0, 10_000),
            at(500, 0, 35_000),
            at(750, 0, 70_000),
            at(1000, 0, 90_000),
            at(1250, 0, 100_000),
        ];

        expect(trimTrackEnds(points, { trimM: 200, trimS: 30 })).toEqual([points[2], points[3]]);
    });

    it("returns [] when fewer than two fixes remain after trimming", () => {
        expect(trimTrackEnds([at(0, 0, 0)])).toEqual([]);
        expect(trimTrackEnds([at(0, 0, 0), at(100, 0, 10_000), at(300, 0, 20_000)])).toEqual([]);
    });
});

describe("prepareTrackForUpload", () => {
    it("drops outliers before trimming and simplifies after trimming", () => {
        const badStart = at(0, 0, 0, 500);
        const spike = at(5000, 0, 3000, 10);
        const trace = [
            badStart,
            at(0, 0, 2000, 10),
            spike,
            at(100, 0, 10_000, 10),
            at(250, 0, 20_000, 10),
            at(400, 2, 30_000, 10),
            at(550, -3, 40_000, 10),
            at(750, 0, 50_000, 10),
            at(1000, 0, 60_000, 10),
        ];

        expect(prepareTrackForUpload(trace, { trimM: 200, toleranceM: 10 })).toEqual([
            trace[4],
            trace[7],
        ]);
    });

    it("returns [] when the cleaned trace is shorter than twice the privacy radius", () => {
        const short = [at(0, 0, 0, 10), at(150, 0, 10_000, 10), at(300, 0, 20_000, 10)];
        expect(prepareTrackForUpload(short, { trimM: 200 })).toEqual([]);
    });
});
