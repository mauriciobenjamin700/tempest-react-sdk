import { clampLatitude, normalizeLongitude, type Coordinate } from "./types";

/**
 * Round a geographic coordinate to a fixed number of decimal places at the source
 * (map click, pin drag, or geolocation fix) to avoid floating-point noise and
 * excessive precision errors on backend APIs.
 *
 * @param point - Coordinate to round.
 * @param decimals - Decimal places to keep. Default: `6` (~0.11 m at the equator).
 * @returns A clamped, normalized, rounded {@link Coordinate}.
 */
export function roundPoint(point: Coordinate, decimals = 6): Coordinate {
    const safeDecimals = Math.max(0, Math.min(12, Math.trunc(decimals)));
    const factor = 10 ** safeDecimals;
    const round = (value: number): number => {
        const rounded = Math.round(value * factor) / factor;
        return Object.is(rounded, -0) ? 0 : rounded;
    };
    return {
        latitude: round(clampLatitude(point.latitude)),
        longitude: round(normalizeLongitude(point.longitude)),
    };
}
