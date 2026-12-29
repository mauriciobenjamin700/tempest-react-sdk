import type { ReactNode } from "react";
import { Button } from "@/components/Button";
import { Drawer } from "@/components/Drawer";
import { Modal } from "@/components/Modal";
import { BrowserSteps } from "@/components/PermissionPage/BrowserSteps";
import { currentPermissionBrowser } from "@/components/PermissionPage/browser-family";
import { PERMISSION_ICONS } from "@/components/PermissionPage/permission-icons";
import type { PermissionKind, PermissionStatus } from "@/hooks/permission-driver";
import type { PermissionPromptContent, PermissionPromptOutcome } from "@/hooks/permission-gate";
import { useBreakpoint } from "@/hooks/use-breakpoint";
import { fill } from "@/i18n/fill";
import { useOptionalI18n } from "@/i18n/i18n-context";
import { COMMON_MESSAGES } from "@/i18n/messages/common";
import { PERMISSION_PAGE_MESSAGES } from "@/i18n/messages/permission-page";
import { tempestText } from "@/i18n/use-tempest-text";
import type { MessageTable, TempestText } from "@/i18n/use-tempest-text";
import { usePromptFlow } from "./use-prompt-flow";
import styles from "./PermissionPrompt.module.css";

/** Props of {@link PermissionPrompt}. */
export interface PermissionPromptProps extends PermissionPromptContent {
    /** Which permission to pre-ask for. `"location"` is an alias of `"geolocation"`. */
    permission: PermissionKind;
    /**
     * Starts a cycle: the status is read first, and the prompt shows only when the
     * permission is not granted yet.
     */
    open: boolean;
    /** Called when a cycle ends, after `onResult`/`onError`. Set `open` to `false` here. */
    onClose: () => void;
    /** Called once per cycle with the status and how the cycle ended. */
    onResult?: (status: PermissionStatus, outcome: PermissionPromptOutcome) => void;
    /** Called when the permission could not be read or asked (no camera, device in use). */
    onError?: (error: Error) => void;
}

/**
 * Pre-permission prompt ("soft ask"), shown before the browser's own prompt.
 *
 * The browser's prompt cannot be restyled, arrives with no context, and a "Block"
 * on it is permanent: the site can never ask again, and only the browser's site
 * settings undo it. This explains first, and calls the browser only from "Permitir".
 * "Agora não", the backdrop and `Escape` close it without calling the browser, so
 * the real question is still available later.
 *
 * Each time `open` turns `true` the status is read first:
 *
 * - `"granted"`: resolves without showing anything.
 * - `"prompt"` or `"unknown"`: the soft ask.
 * - `"denied"`: the blocked variant, with the steps to unblock in this browser. It
 *   reads the status again when the permission changes, when the tab or the window
 *   regains focus and on "Verificar de novo", and ends once the permission is
 *   granted.
 * - no API for it (no HTTPS for the camera, iOS outside an installed app for
 *   notifications): why, and a close button.
 *
 * For a flow that starts in a click handler, prefer {@link usePermissionPrompt}.
 *
 * @example
 * const [asking, setAsking] = useState(false);
 *
 * <PermissionPrompt
 *     permission="camera"
 *     open={asking}
 *     onClose={() => setAsking(false)}
 *     onResult={(status, outcome) => console.info(status, outcome)}
 * />
 */
export function PermissionPrompt({
    permission,
    open,
    onClose,
    onResult,
    onError,
    presentation,
    icon,
    title,
    rationale,
    deniedRationale,
    labels,
    locale,
    driver,
}: PermissionPromptProps) {
    const i18n = useOptionalI18n();
    const { isMobile } = useBreakpoint();
    const flow = usePromptFlow({ permission, open, driver, onResult, onError, onClose });
    const { phase } = flow;

    const say = <K extends string>(
        table: MessageTable<K>,
        key: K,
        params?: Parameters<TempestText<K>["t"]>[1],
    ): string =>
        locale
            ? fill(table[locale]?.[key] ?? table["pt-BR"][key], params)
            : tempestText(i18n, table, key, params);
    const t: TempestText<keyof (typeof PERMISSION_PAGE_MESSAGES)["en"]>["t"] = (key, params) =>
        say(PERMISSION_PAGE_MESSAGES, key, params);

    const kind = permission === "location" ? "geolocation" : permission;
    const requesting = phase === "requesting";
    const heading = title ?? t(`tempest.permission.${kind}.title`);
    const recheck = labels?.recheck ?? t("tempest.permission.recheck");
    const resolvedIcon = icon === undefined ? PERMISSION_ICONS[permission] : icon;

    let copy: string;
    let steps: ReactNode = null;
    let primary: ReactNode = null;
    if (phase === "unsupported") {
        copy = t(`tempest.permission.${kind}.unsupported`);
    } else if (phase === "blocked") {
        copy = deniedRationale ?? t(`tempest.permission.${kind}.denied`);
        steps = (
            <BrowserSteps
                browser={currentPermissionBrowser()}
                name={t(`tempest.permission.${kind}.name`)}
                recheck={recheck}
                t={t}
            />
        );
        primary = (
            <Button fullWidth onClick={flow.recheck}>
                {recheck}
            </Button>
        );
    } else {
        copy = rationale ?? t(`tempest.permission.${kind}.rationale`);
        primary = (
            <Button fullWidth loading={requesting} onClick={flow.allow}>
                {labels?.allow ?? t("tempest.permission.allow")}
            </Button>
        );
    }

    const Surface = (presentation ?? (isMobile ? "sheet" : "dialog")) === "sheet" ? Sheet : Dialog;

    return (
        <Surface
            open={open && phase !== "hidden"}
            busy={requesting}
            label={heading}
            onClose={flow.dismiss}
            footer={
                <div className={styles.actions}>
                    {primary}
                    <Button
                        fullWidth
                        variant={phase === "unsupported" ? "secondary" : "ghost"}
                        disabled={requesting}
                        onClick={flow.dismiss}
                    >
                        {phase === "unsupported"
                            ? say(COMMON_MESSAGES, "tempest.common.close")
                            : (labels?.notNow ?? t("tempest.permission.notNow"))}
                    </Button>
                </div>
            }
        >
            <div className={styles.body} data-phase={phase}>
                {resolvedIcon != null && resolvedIcon !== false && (
                    <div className={styles.badge}>{resolvedIcon}</div>
                )}
                <h2 className={styles.title}>{heading}</h2>
                <p className={styles.text}>{copy}</p>
                {steps}
            </div>
        </Surface>
    );
}

interface SurfaceProps {
    open: boolean;
    /** The browser's prompt is up: nothing here may close the dialog under it. */
    busy: boolean;
    label: string;
    onClose: () => void;
    footer: ReactNode;
    children: ReactNode;
}

function Sheet({ open, busy, label, onClose, footer, children }: SurfaceProps) {
    return (
        <Drawer
            open={open}
            onClose={onClose}
            placement="bottom"
            fitContent
            showHandle
            hideCloseButton
            closeOnBackdrop={!busy}
            closeOnEsc={!busy}
            aria-label={label}
            className={styles.sheet}
            footer={footer}
        >
            {children}
        </Drawer>
    );
}

function Dialog({ open, busy, label, onClose, footer, children }: SurfaceProps) {
    return (
        <Modal
            open={open}
            onClose={onClose}
            size="sm"
            hideCloseButton
            closeOnBackdrop={!busy}
            closeOnEsc={!busy}
            aria-label={label}
            footer={footer}
        >
            {children}
        </Modal>
    );
}
