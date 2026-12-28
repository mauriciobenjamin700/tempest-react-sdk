import type { ReactNode } from "react";

import type { TempestLocale } from "@/i18n/use-tempest-text";
import type { PermissionDriver, PermissionKind, PermissionStatus } from "./permission-driver";

/** Texts of the `PermissionPrompt` buttons; each wins over the catalog. */
export interface PermissionPromptLabels {
    /** Default: `tempest.permission.allow` ("Permitir" / "Allow"). */
    allow: string;
    /** Default: `tempest.permission.notNow` ("Agora não" / "Not now"). */
    notNow: string;
    /**
     * Default: `tempest.permission.recheck` ("Verificar de novo" / "Check again").
     * The React Native SDK has `settings` here, for a button that opens the system
     * settings; a page cannot open the browser's site settings.
     */
    recheck: string;
}

/**
 * How a prompt ended:
 *
 * - `"already"`: the permission was granted before the prompt showed.
 * - `"system"`: the person pressed "Permitir" and the browser's prompt answered.
 * - `"dismissed"`: "Agora não", the backdrop or `Escape`; the browser was not
 *   asked.
 * - `"settings"`: the permission was granted in the site settings and read again.
 */
export type PermissionPromptOutcome = "already" | "system" | "dismissed" | "settings";

/** What a prompt shows, shared by the component props and the `ask` options. */
export interface PermissionPromptContent {
    /**
     * `"sheet"` slides up from the bottom (`Drawer`), `"dialog"` is a centred
     * `Modal`. Default: the sheet below the `md` breakpoint, the dialog from it up.
     */
    presentation?: "sheet" | "dialog";
    /**
     * Illustration above the title. Default: the permission's icon in a tinted
     * badge. `null` hides it.
     */
    icon?: ReactNode;
    /** Heading. Default: `tempest.permission.<permission>.title`. */
    title?: string;
    /**
     * Why the app needs it, shown in the pre-permission prompt only. Default:
     * `tempest.permission.<permission>.rationale`.
     */
    rationale?: string;
    /**
     * Text shown in the blocked variant, above the steps to unblock. Default:
     * `tempest.permission.<permission>.denied`.
     */
    deniedRationale?: string;
    /** Button texts. */
    labels?: Partial<PermissionPromptLabels>;
    /** Language of the built-in texts. Default: the `I18nProvider`'s, else pt-BR. */
    locale?: TempestLocale;
    /** Reads and requests the permission. Default: the browser's own APIs. */
    driver?: PermissionDriver;
}

/**
 * Where a dismissal is kept for `cooldownDays`. `localStorage` fits, and so does an
 * async store with the same two methods.
 */
export interface PermissionPromptStorage {
    getItem: (key: string) => string | null | Promise<string | null>;
    setItem: (key: string, value: string) => void | Promise<void>;
}

/** Options of `ask`, from `usePermissionPrompt`. */
export interface PermissionPromptOptions extends PermissionPromptContent {
    /**
     * After "Agora não", resolve the current status without showing the prompt for
     * this many days. Off by default.
     */
    cooldownDays?: number;
    /** Where the dismissal is kept for `cooldownDays`. Default: `localStorage`. */
    storage?: PermissionPromptStorage;
}

/**
 * Show the pre-permission prompt for `kind` when it is needed and resolve the
 * resulting status. Returned by `usePermissionPrompt`.
 */
export type PermissionAsk = (
    kind: PermissionKind,
    options?: PermissionPromptOptions,
) => Promise<PermissionStatus>;

/**
 * How code outside React (`WebPushClient`, `createPositionTracker`) opts into the
 * prompt: the `ask` of `usePermissionPrompt`, alone or with prompt options.
 */
export type PermissionPromptGate =
    PermissionAsk | (PermissionPromptOptions & { ask: PermissionAsk });

/**
 * How a hook opts into the prompt: `true` for the default texts, or the prompt
 * options. The hook finds the nearest `ModalsProvider` by itself.
 */
export type PermissionPromptSetting = boolean | PermissionPromptOptions;

/**
 * Run an integration's permission request through the prompt.
 *
 * @param gate - The `ask`, alone or with prompt options.
 * @param kind - The permission.
 * @param driver - The integration's own read/request pair; the browser's when
 *   omitted. A `driver` in the options wins.
 * @returns The status the prompt resolved.
 */
export function askThroughGate(
    gate: PermissionPromptGate,
    kind: PermissionKind,
    driver?: PermissionDriver,
): Promise<PermissionStatus> {
    if (typeof gate === "function") return gate(kind, driver && { driver });
    const { ask, ...options } = gate;
    return ask(kind, { ...options, driver: options.driver ?? driver });
}
