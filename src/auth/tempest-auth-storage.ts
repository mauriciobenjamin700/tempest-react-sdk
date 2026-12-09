/** The session as the shared storage holds it, see `readShared`. */
export interface SharedSession<TUser> {
    user: TUser | null;
    token: string | null;
    refreshToken: string | null;
    lineage: string | null;
}

/**
 * The keys `createTempestAuth` keeps next to the persisted store: the refresh
 * token and the session lineage, plus what this tab last read or wrote there.
 */
export interface SessionSlots<TUser> {
    /** The storage key of the refresh token. */
    refreshKey: string;
    /** The storage key of the session lineage. */
    lineageKey: string;
    /** The storage the session lives in, or null without a window (SSR). */
    area: () => Storage | null;
    /** The refresh token as the storage holds it now. */
    readRefreshToken: () => string | null;
    /** Write, or clear with null, the refresh token — held and stored. */
    writeRefreshToken: (token: string | null) => void;
    /** Write, or clear with null, the session lineage — held and stored. */
    writeLineage: (lineage: string | null) => void;
    /** The refresh token this tab last read or wrote. */
    heldRefreshToken: () => string | null;
    /** The session lineage this tab last read or wrote. */
    heldLineage: () => string | null;
    /**
     * Take what another tab stored as held, without writing anything back.
     *
     * @param refreshToken - The stored refresh token.
     * @param lineage - The stored lineage.
     */
    adopt: (refreshToken: string | null, lineage: string | null) => void;
    /** Read the whole stored session, see `SharedSession`. */
    readShared: () => SharedSession<TUser> | null;
}

/**
 * Bind the refresh-token and lineage keys of one `createTempestAuth` preset.
 *
 * The held values start as whatever the storage holds when the preset is
 * built, and every write goes to the storage synchronously — which is what
 * lets `followSharedSession` read any difference between held and stored as
 * another tab's write.
 *
 * @param storeName - The preset's persist key; the other keys derive from it.
 * @param storage - Whether the session lives in `localStorage` or
 *   `sessionStorage`.
 * @returns The bound slots.
 */
export function createSessionSlots<TUser>(
    storeName: string,
    storage: "local" | "session",
): SessionSlots<TUser> {
    const refreshKey = `${storeName}-refresh`;
    const lineageKey = `${storeName}-lineage`;

    function area(): Storage | null {
        if (typeof window === "undefined") return null;
        return storage === "session" ? window.sessionStorage : window.localStorage;
    }
    function readRefreshToken(): string | null {
        return area()?.getItem(refreshKey) ?? null;
    }
    let heldRefreshToken: string | null = readRefreshToken();
    function writeRefreshToken(token: string | null): void {
        heldRefreshToken = token;
        const s = area();
        if (!s) return;
        if (token) s.setItem(refreshKey, token);
        else s.removeItem(refreshKey);
    }

    let heldLineage: string | null = area()?.getItem(lineageKey) ?? null;
    function writeLineage(lineage: string | null): void {
        heldLineage = lineage;
        const s = area();
        if (!s) return;
        if (lineage) s.setItem(lineageKey, lineage);
        else s.removeItem(lineageKey);
    }

    /**
     * Read the session as the shared storage holds it: the persisted
     * `{ user, token }`, the stored refresh token and the session lineage.
     *
     * Read straight from storage rather than through
     * `useAuthStore.persist.rehydrate()`: a rehydration that finds no entry —
     * another tab ran `localStorage.clear()` — merges nothing and keeps the
     * session this tab holds, which is the stale session this exists to drop.
     * An entry that does not parse counts as no session.
     *
     * @returns The stored session, or null without storage (SSR).
     */
    function readShared(): SharedSession<TUser> | null {
        const s = area();
        if (!s) return null;
        const refreshToken = s.getItem(refreshKey);
        const lineage = s.getItem(lineageKey);
        const raw = s.getItem(storeName);
        if (!raw) return { user: null, token: null, refreshToken, lineage };
        try {
            const parsed = JSON.parse(raw) as {
                state?: { user?: TUser | null; token?: string | null };
            };
            return {
                user: parsed.state?.user ?? null,
                token: parsed.state?.token ?? null,
                refreshToken,
                lineage,
            };
        } catch {
            return { user: null, token: null, refreshToken, lineage };
        }
    }

    return {
        refreshKey,
        lineageKey,
        area,
        readRefreshToken,
        writeRefreshToken,
        writeLineage,
        heldRefreshToken: () => heldRefreshToken,
        heldLineage: () => heldLineage,
        adopt: (refreshToken, lineage) => {
            heldRefreshToken = refreshToken;
            heldLineage = lineage;
        },
        readShared,
    };
}
