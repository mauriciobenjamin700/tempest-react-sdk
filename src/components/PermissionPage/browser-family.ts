/**
 * Browser families whose site-settings path `PermissionPage` describes.
 *
 * - `"chromium"` — Chrome, Edge, Opera, Samsung Internet, on desktop and Android.
 * - `"firefox"` — Firefox on desktop and Android.
 * - `"safari"` — Safari on macOS.
 * - `"ios"` — every browser on iPhone and iPad (all of them are WebKit, and the
 *   per-site switch lives in the same place).
 * - `"other"` — anything else: generic instructions.
 */
export type PermissionBrowser = "chromium" | "firefox" | "safari" | "ios" | "other";

/**
 * Pick the family whose instructions fit this user agent.
 *
 * iOS is checked first because Chrome and Firefox on iOS carry their own tokens
 * (`CriOS`, `FxiOS`) but follow the WebKit settings path. An iPad in desktop mode
 * sends a Mac user agent; `maxTouchPoints > 1` tells it apart, as in `isIOS`.
 *
 * @param ua - `navigator.userAgent`.
 * @param maxTouchPoints - `navigator.maxTouchPoints`.
 * @returns The family.
 */
export function detectPermissionBrowser(ua: string, maxTouchPoints: number = 0): PermissionBrowser {
    if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)) return "ios";
    if (/Firefox\//.test(ua)) return "firefox";
    if (/Chrome\/|Chromium\/|Edg\//.test(ua)) return "chromium";
    if (/Safari\//.test(ua) && /Version\//.test(ua)) return "safari";
    return "other";
}

/**
 * {@link detectPermissionBrowser} for the running browser, `"other"` without one.
 *
 * @returns The family.
 */
export function currentPermissionBrowser(): PermissionBrowser {
    if (typeof navigator === "undefined") return "other";
    return detectPermissionBrowser(navigator.userAgent ?? "", navigator.maxTouchPoints ?? 0);
}
