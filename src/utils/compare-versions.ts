/**
 * Compare two dot-separated version strings, the check behind a forced update.
 *
 * Ported from `tempest-react-native-sdk`'s `compareVersions`, rule for rule, so
 * one `minimum` served by the backend gates the web and the native app the same
 * way:
 *
 * - a leading `v`/`V` and surrounding whitespace are dropped (`"v1.2"`);
 * - missing trailing segments count as `0` (`"1.2"` equals `"1.2.0"`);
 * - segments compare as numbers, not text (`"1.10"` is after `"1.9"`);
 * - a pre-release or build suffix (`-beta.1`, `+build.3`) is **ignored**, so
 *   `"2.0.0-beta.1"` equals `"2.0.0"`. Strict semver orders the pre-release
 *   first; here a beta build of the required version is not forced to update.
 *   This is deliberate parity with the native SDK, pinned by a test;
 * - a segment that is not a number (`"x"`) and an empty string read as `0`.
 *
 * @param current - The version running now — the app's build version.
 * @param minimum - The lowest version still allowed.
 * @returns `-1` when `current` is older than `minimum`, `0` when equal, `1` when newer.
 *
 * @example
 * if (compareVersions(APP_VERSION, config.minimumVersion) < 0) {
 *     return <ForceUpdatePage minimumVersion={config.minimumVersion} currentVersion={APP_VERSION} />;
 * }
 */
export function compareVersions(current: string, minimum: string): -1 | 0 | 1 {
    const left = parseVersion(current);
    const right = parseVersion(minimum);
    const length = Math.max(left.length, right.length);
    for (let index = 0; index < length; index += 1) {
        const a = left[index] ?? 0;
        const b = right[index] ?? 0;
        if (a < b) return -1;
        if (a > b) return 1;
    }
    return 0;
}

/**
 * Split a version into its numeric segments, with the rules {@link compareVersions} documents.
 *
 * @param raw - The version string.
 * @returns The segments; `[0]` for an empty core.
 */
function parseVersion(raw: string): number[] {
    const core = raw.trim().replace(/^v/i, "").split(/[-+]/)[0] ?? "";
    if (!core) return [0];
    return core.split(".").map((part) => {
        const parsed = Number.parseInt(part, 10);
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    });
}
