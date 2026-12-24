import type { PermissionKind } from "@/hooks/permission-driver";
import type { PermissionPromptStorage } from "@/hooks/permission-gate";

/** Prefix of the key holding when a prompt was last answered with "Agora não". */
export const PERMISSION_PROMPT_DISMISSED_KEY = "tempest:permission-prompt-dismissed";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Where one permission's dismissal lives. `"location"` shares `"geolocation"`'s.
 *
 * @param kind - The permission.
 * @returns The storage key.
 */
function keyOf(kind: PermissionKind): string {
    return `${PERMISSION_PROMPT_DISMISSED_KEY}/${kind === "location" ? "geolocation" : kind}`;
}

/**
 * Whether the prompt of `kind` was dismissed less than `days` days ago.
 *
 * A store that throws (private mode, storage blocked in a frame) or holds
 * something that is not a date counts as "not dismissed": showing the prompt once
 * more is the smaller harm.
 *
 * @param storage - Where the dismissal lives.
 * @param kind - The permission.
 * @param days - Cooldown length.
 * @returns `true` while the cooldown lasts.
 */
export async function isPromptCoolingDown(
    storage: PermissionPromptStorage | undefined,
    kind: PermissionKind,
    days: number,
): Promise<boolean> {
    try {
        const raw = await (storage ?? window.localStorage).getItem(keyOf(kind));
        const at = raw === null ? Number.NaN : Number(raw);
        return Number.isFinite(at) && Date.now() - at < days * DAY_MS;
    } catch {
        return false;
    }
}

/**
 * Record that the prompt of `kind` was dismissed now. A store that refuses the
 * write is ignored: the next ask shows the prompt again.
 *
 * @param storage - Where the dismissal lives.
 * @param kind - The permission.
 */
export async function markPromptDismissed(
    storage: PermissionPromptStorage | undefined,
    kind: PermissionKind,
): Promise<void> {
    try {
        await (storage ?? window.localStorage).setItem(keyOf(kind), String(Date.now()));
    } catch {
        return;
    }
}
