/**
 * #667 trace preparation benchmark (no Kalman — discarded in phase 0):
 * sweeps outlier rejection (`maxSpeedMps`), Douglas–Peucker simplification
 * (`toleranceM`) and LGPD end trimming (`trimM` / `trimS`) on the Kubicka et al.
 * dataset (Zenodo 57731, CC BY-SA 4.0; 100 drives, 247 251 fixes).
 *
 * Needs the built package (`npm run build`): imports `dist/geo/*.js` directly.
 *
 * Run:
 *
 *     npm run build && node scripts/bench-trace-prep.mjs [cache-dir]
 */
import { tmpdir } from "node:os";
import { unzipSync } from "fflate";
import { loadZip, recordTags, records, table } from "./kubicka-dataset.mjs";
import { createRoadGraph } from "../dist/geo/road-graph.js";
import { matchToRoads } from "../dist/geo/map-matching.js";

const EARTH_RADIUS_M = 6_371_008.8;
const DEG = Math.PI / 180;
const SPEED_CAPS = [Infinity, 80, 60, 50, 40, 30];
const DP_TOLERANCES = [0, 2, 5, 10, 15, 20, 30, 50];
const TRIM_METRES = [0, 100, 150, 200, 300, 500];
const TRIM_SECONDS = [0, 15, 30, 60, 120];

/**
 * Great-circle distance in metres between two coordinates.
 *
 * @param {{ latitude: number, longitude: number }} a - First point.
 * @param {{ latitude: number, longitude: number }} b - Second point.
 * @returns {number} Distance in metres.
 */
function distM(a, b) {
    const dLat = (b.latitude - a.latitude) * DEG;
    const dLon = (b.longitude - a.longitude) * DEG;
    const lat1 = a.latitude * DEG;
    const lat2 = b.latitude * DEG;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Drop fixes that imply a speed above `maxSpeedMps` relative to the last kept fix.
 *
 * @param {readonly { latitude: number, longitude: number, timestamp: number }[]} points - Input trace.
 * @param {number} maxSpeedMps - Speed cap in m/s.
 * @returns {{ latitude: number, longitude: number, timestamp: number }[]} Filtered trace.
 */
function rejectSpeedOutliers(points, maxSpeedMps) {
    if (!Number.isFinite(maxSpeedMps) || points.length <= 1) return points.slice();
    const out = [points[0]];
    for (let i = 1; i < points.length; i += 1) {
        const prev = out[out.length - 1];
        const curr = points[i];
        const dtS = (curr.timestamp - prev.timestamp) / 1000;
        if (dtS <= 0 || distM(prev, curr) / dtS <= maxSpeedMps) out.push(curr);
    }
    return out;
}

/**
 * Perpendicular distance from point `p` to segment `a→b` in a local plane.
 *
 * @param {{ latitude: number, longitude: number }} p - Test point.
 * @param {{ latitude: number, longitude: number }} a - Segment start.
 * @param {{ latitude: number, longitude: number }} b - Segment end.
 * @returns {number} Distance in metres.
 */
function perpendicularM(p, a, b) {
    const lat0 = ((a.latitude + b.latitude) / 2) * DEG;
    const kx = EARTH_RADIUS_M * DEG * Math.cos(lat0);
    const ky = EARTH_RADIUS_M * DEG;
    const ax = a.longitude * kx;
    const ay = a.latitude * ky;
    const bx = b.longitude * kx;
    const by = b.latitude * ky;
    const px = p.longitude * kx;
    const py = p.latitude * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Iterative Douglas–Peucker simplification keeping original endpoints.
 *
 * @param {readonly { latitude: number, longitude: number, timestamp: number }[]} points - Input trace.
 * @param {number} toleranceM - Max allowed perpendicular error in metres.
 * @returns {{ latitude: number, longitude: number, timestamp: number }[]} Simplified trace.
 */
function simplify(points, toleranceM) {
    if (toleranceM <= 0 || points.length <= 2) return points.slice();
    const keep = new Uint8Array(points.length);
    keep[0] = 1;
    keep[points.length - 1] = 1;
    const stack = [[0, points.length - 1]];
    while (stack.length > 0) {
        const [start, end] = stack.pop();
        let maxD = -1;
        let split = -1;
        for (let i = start + 1; i < end; i += 1) {
            const d = perpendicularM(points[i], points[start], points[end]);
            if (d > maxD) {
                maxD = d;
                split = i;
            }
        }
        if (maxD > toleranceM && split !== -1) {
            keep[split] = 1;
            if (split - start > 1) stack.push([start, split]);
            if (end - split > 1) stack.push([split, end]);
        }
    }
    const out = [];
    for (let i = 0; i < points.length; i += 1) {
        if (keep[i]) out.push(points[i]);
    }
    return out;
}

/**
 * Trim `trimM` metres and `trimS` seconds from both ends of a trace.
 *
 * @param {readonly { latitude: number, longitude: number, timestamp: number }[]} points - Input trace.
 * @param {number} trimM - Distance to trim from each end in metres.
 * @param {number} trimS - Duration to trim from each end in seconds.
 * @returns {{ latitude: number, longitude: number, timestamp: number }[]} Trimmed trace.
 */
function trimEnds(points, trimM, trimS) {
    if (points.length === 0) return [];
    const cum = new Float64Array(points.length);
    for (let i = 1; i < points.length; i += 1) {
        cum[i] = cum[i - 1] + distM(points[i - 1], points[i]);
    }
    const total = cum[points.length - 1];
    const tStart = points[0].timestamp;
    const tEnd = points[points.length - 1].timestamp;
    const trimMs = trimS * 1000;
    let first = 0;
    while (
        first < points.length &&
        (cum[first] < trimM || points[first].timestamp - tStart < trimMs)
    ) {
        first += 1;
    }
    let last = points.length - 1;
    while (last >= first && (total - cum[last] < trimM || tEnd - points[last].timestamp < trimMs)) {
        last -= 1;
    }
    return first <= last ? points.slice(first, last + 1) : [];
}

/**
 * Undirected key of an edge between two node indices.
 *
 * @param {number} a - First node index.
 * @param {number} b - Second node index.
 * @returns {string} Canonical key.
 */
function edgeKey(a, b) {
    return a < b ? `${a}:${b}` : `${b}:${a}`;
}

/**
 * Score matched routes against the ground-truth route lengths.
 *
 * @param {object} drive - Prepared drive entry.
 * @param {readonly object[]} fixes - Fixes to match.
 * @returns {{ kept: number, truthLen: number, hitLen: number, extraLen: number, breaks: number, rightFix: number, totalFix: number }}
 */
function scoreDrive(drive, fixes) {
    const result = matchToRoads(fixes, drive.graph);
    const seen = new Set();
    let hitLen = 0;
    let extraLen = 0;
    for (const route of result.routes) {
        for (const step of route.edges) {
            const key = edgeKey(step.edge.from, step.edge.to);
            if (seen.has(key)) continue;
            seen.add(key);
            const len = drive.lenByKey.get(key) ?? 0;
            if (drive.truthKeys.has(key)) hitLen += len;
            else extraLen += len;
        }
    }
    let rightFix = 0;
    for (const match of result.matches) {
        if (match && drive.truthKeys.has(edgeKey(match.edge.from, match.edge.to))) rightFix += 1;
    }
    return {
        kept: fixes.length,
        truthLen: drive.truthLen,
        hitLen,
        extraLen,
        breaks: result.breaks,
        rightFix,
        totalFix: fixes.length,
    };
}

/**
 * Print a summary row for a sweep.
 *
 * @param {string} label - Row label.
 * @param {number} totalRaw - Original fix count.
 * @param {object[]} rows - Per-drive scores.
 */
function printRow(label, totalRaw, rows) {
    const kept = rows.reduce((s, r) => s + r.kept, 0);
    const truthLen = rows.reduce((s, r) => s + r.truthLen, 0);
    const hitLen = rows.reduce((s, r) => s + r.hitLen, 0);
    const extraLen = rows.reduce((s, r) => s + r.extraLen, 0);
    const breaks = rows.reduce((s, r) => s + r.breaks, 0);
    const rightFix = rows.reduce((s, r) => s + r.rightFix, 0);
    const pct = (a, b) => `${((100 * a) / b).toFixed(2)}%`;
    console.log(
        `${label.padEnd(14)} kept ${pct(kept, totalRaw).padStart(7)} (${String(kept).padStart(6)}) | ` +
            `rightFix ${pct(rightFix, kept).padStart(7)} | route ${pct(hitLen, truthLen).padStart(7)} | ` +
            `extra ${pct(extraLen, truthLen).padStart(6)} | breaks ${String(breaks).padStart(4)}`,
    );
}

const cacheDir = process.argv[2] ?? tmpdir();
const zipBytes = await loadZip(cacheDir);
const files = unzipSync(zipBytes);
const tags = recordTags(files);
const byId = records(files);

const drives = [];
let totalRaw = 0;
for (const [id, entry] of [...byId.entries()].sort()) {
    const nodeRows = table(entry.nodes);
    const arcRows = table(entry.arcs);
    const routeRows = table(entry.route);
    const trackRows = table(entry.track);
    const nodes = nodeRows.map(([longitude, latitude]) => ({ latitude, longitude }));
    const edges = arcRows.map(([from, to]) => ({ from, to }));
    const graph = createRoadGraph({ nodes, edges });
    const lenByKey = new Map();
    for (const e of edges) {
        const key = edgeKey(e.from, e.to);
        if (!lenByKey.has(key)) lenByKey.set(key, distM(nodes[e.from], nodes[e.to]));
    }
    const truthKeys = new Set();
    let truthLen = 0;
    for (const [arcIndex] of routeRows) {
        const [from, to] = arcRows[arcIndex];
        const key = edgeKey(from, to);
        if (!truthKeys.has(key)) {
            truthKeys.add(key);
            truthLen += lenByKey.get(key) ?? 0;
        }
    }
    const track = trackRows.map(([longitude, latitude, t]) => ({
        latitude,
        longitude,
        timestamp: Math.round(t * 1000),
    }));
    totalRaw += track.length;
    drives.push({
        id,
        graph,
        track,
        truthKeys,
        lenByKey,
        truthLen,
        hives: (tags.get(id) ?? []).includes("hives"),
    });
}

console.log(`Loaded ${drives.length} drives, ${totalRaw} fixes`);
console.log("\n=== Outlier rejection (maxSpeedMps) ===");
for (const cap of SPEED_CAPS) {
    const rows = drives.map((d) => scoreDrive(d, rejectSpeedOutliers(d.track, cap)));
    printRow(cap === Infinity ? "none" : `${cap} m/s`, totalRaw, rows);
}

console.log("\n=== Douglas-Peucker (toleranceM, all drives) ===");
for (const tol of DP_TOLERANCES) {
    const rows = drives.map((d) => scoreDrive(d, simplify(d.track, tol)));
    printRow(`${tol} m`, totalRaw, rows);
}

console.log("\n=== Douglas-Peucker (toleranceM, non-hives 97 drives) ===");
const nonHives = drives.filter((d) => !d.hives);
const nonHivesRaw = nonHives.reduce((s, d) => s + d.track.length, 0);
for (const tol of DP_TOLERANCES) {
    const rows = nonHives.map((d) => scoreDrive(d, simplify(d.track, tol)));
    printRow(`${tol} m`, nonHivesRaw, rows);
}

console.log("\n=== LGPD trim by straight-line radius (trimM, default method) ===");
for (const trimM of TRIM_METRES) {
    let survived = 0;
    let kept = 0;
    for (const d of drives) {
        const origin = d.track[0];
        const dest = d.track[d.track.length - 1];
        let first = 0;
        while (first < d.track.length && distM(origin, d.track[first]) < trimM) first += 1;
        let last = d.track.length - 1;
        while (last >= first && distM(dest, d.track[last]) < trimM) last -= 1;
        if (last - first + 1 >= 2) {
            survived += 1;
            kept += last - first + 1;
        }
    }
    console.log(
        `${`${trimM} m`.padEnd(10)} drives >=2 pts: ${String(survived).padStart(3)}/100 | ` +
            `kept ${((100 * kept) / totalRaw).toFixed(2).padStart(6)}%`,
    );
}

console.log("\n=== LGPD trim by cumulative distance (trimM, comparison) ===");
for (const trimM of TRIM_METRES) {
    let survived = 0;
    let kept = 0;
    for (const d of drives) {
        const trimmed = trimEnds(d.track, trimM, 0);
        if (trimmed.length >= 2) survived += 1;
        kept += trimmed.length;
    }
    console.log(
        `${`${trimM} m`.padEnd(10)} drives >=2 pts: ${String(survived).padStart(3)}/100 | ` +
            `kept ${((100 * kept) / totalRaw).toFixed(2).padStart(6)}%`,
    );
}

console.log("\n=== LGPD trim by duration (trimS) ===");
for (const trimS of TRIM_SECONDS) {
    let survived = 0;
    let kept = 0;
    for (const d of drives) {
        const trimmed = trimEnds(d.track, 0, trimS);
        if (trimmed.length >= 2) survived += 1;
        kept += trimmed.length;
    }
    console.log(
        `${`${trimS} s`.padEnd(10)} drives >=2 pts: ${String(survived).padStart(3)}/100 | ` +
            `kept ${((100 * kept) / totalRaw).toFixed(2).padStart(6)}%`,
    );
}
