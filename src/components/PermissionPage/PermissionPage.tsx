import { useEffect, useId } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Bell, Camera, MapPin, Mic } from "lucide-react";
import { Button } from "@/components/Button";
import { Spinner } from "@/components/Spinner";
import { useLatestRef } from "@/hooks/use-latest-ref";
import { usePermissionStatus } from "@/hooks/use-permission-status";
import type { PermissionKind } from "@/hooks/use-permission-status";
import { PERMISSION_PAGE_MESSAGES } from "@/i18n/messages/permission-page";
import { useTempestText } from "@/i18n/use-tempest-text";
import type { TempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import { currentPermissionBrowser } from "./browser-family";
import type { PermissionBrowser } from "./browser-family";
import styles from "./PermissionPage.module.css";

/** Props for {@link PermissionPage}. Same names as the React Native SDK's, where the Web allows. */
export interface PermissionPageProps {
    /** Which permission to check and request. `"location"` is an alias of `"geolocation"`. */
    permission: PermissionKind;
    /** Rendered once the permission is granted. */
    children?: ReactNode;
    /** Called each time the permission becomes granted — once per transition, not per render. */
    onGranted?: () => void;
    /** Heading. Defaults to `tempest.permission.<permission>.title`. */
    title?: string;
    /**
     * Why the app needs access, shown before asking and again when blocked.
     * Defaults to `tempest.permission.<permission>.rationale` before asking and
     * `.denied` when blocked.
     */
    rationale?: string;
    /** Icon above the heading. Defaults to a camera, microphone, pin or bell. `null` hides it. */
    icon?: ReactNode;
    /** Label of the request button. Default `tempest.permission.allow` ("Permitir" / "Allow"). */
    allowLabel?: string;
    /**
     * Label of the button shown when blocked, which re-reads the status. Default
     * `tempest.permission.recheck` ("Verificar de novo" / "Check again"). The
     * React Native SDK has `settingsLabel` here, for a button that opens the
     * system settings; a page cannot open the browser's site settings.
     */
    recheckLabel?: string;
    /**
     * Steps to unblock, replacing the built-in ones for the detected browser.
     * `null` hides the list.
     */
    instructions?: ReactNode;
    /** Browser family whose steps to show. Detected from the user agent when omitted. */
    browser?: PermissionBrowser;
    /** Heading when the request fails for a reason other than a refusal. */
    errorTitle?: string;
    /** Text under `errorTitle`. */
    errorDescription?: string;
    /** Label of the retry button in the error state. Default `tempest.permission.retry`. */
    retryLabel?: string;
    /** Class on the outer element (not rendered once granted). */
    className?: string;
    /** Style on the outer element — the Web counterpart of the React Native `style`. */
    style?: CSSProperties;
}

type CopyKey = "title" | "rationale" | "denied" | "unsupported" | "name";

type PermissionPageKey = keyof (typeof PERMISSION_PAGE_MESSAGES)["en"];

const ICONS: Record<PermissionKind, ReactNode> = {
    camera: <Camera size={24} aria-hidden="true" />,
    microphone: <Mic size={24} aria-hidden="true" />,
    geolocation: <MapPin size={24} aria-hidden="true" />,
    location: <MapPin size={24} aria-hidden="true" />,
    notifications: <Bell size={24} aria-hidden="true" />,
};

/**
 * Full-page gate for a browser permission: explains why the app needs it, asks,
 * and when blocked shows how to unblock it in this browser.
 *
 * Built on {@link usePermissionStatus}. Each status has its screen:
 *
 * - `"granted"` — `children` (nothing else) and `onGranted`.
 * - `"prompt"` / `"unknown"` — title, rationale and the allow button. `"unknown"`
 *   gets the same screen because asking is the only way to find out.
 * - `"denied"` — the rationale, the steps for the detected browser and a re-check
 *   button. The browser will not prompt again, so there is no allow button; the
 *   page also re-reads by itself when the settings change or the tab comes back.
 * - not supported (no HTTPS for the camera, iOS outside an installed app for
 *   notifications) — why, and no button.
 * - a request that failed for another reason (no camera, device in use) — the
 *   error text and a retry.
 *
 * The prompt opens only from the button, never on mount: a prompt fired before
 * the person knows why is the most reliable way to earn a permanent block.
 *
 * @example
 * <PermissionPage permission="camera" rationale="Para escanear o QR do ingresso.">
 *     <Scanner />
 * </PermissionPage>
 */
export function PermissionPage({
    permission,
    children,
    onGranted,
    title,
    rationale,
    icon,
    allowLabel,
    recheckLabel,
    instructions,
    browser,
    errorTitle,
    errorDescription,
    retryLabel,
    className,
    style,
}: PermissionPageProps) {
    const text = useTempestText(PERMISSION_PAGE_MESSAGES);
    const state = usePermissionStatus(permission);
    const headingId = useId();
    const onGrantedRef = useLatestRef(onGranted);

    useEffect(() => {
        if (state.granted) onGrantedRef.current?.();
    }, [state.granted, onGrantedRef]);

    if (state.granted) return <>{children ?? null}</>;

    const kind = permission === "location" ? "geolocation" : permission;
    const copy = (key: CopyKey): string => text.t(`tempest.permission.${kind}.${key}`);
    const resolvedIcon = icon === undefined ? ICONS[permission] : icon;
    const recheck = recheckLabel ?? text.t("tempest.permission.recheck");

    if (state.isLoading) {
        return (
            <section className={cn(styles.page, className)} style={style} aria-busy="true">
                <Spinner size="lg" label={text.t("tempest.permission.loading")} />
            </section>
        );
    }

    let heading: string = title ?? copy("title");
    let body: ReactNode;
    let action: ReactNode = null;
    let steps: ReactNode = null;

    if (state.error) {
        heading = errorTitle ?? text.t("tempest.permission.errorTitle");
        body = errorDescription ?? text.t("tempest.permission.errorDescription");
        action = (
            <Button variant="secondary" onClick={() => void state.refresh()}>
                {retryLabel ?? text.t("tempest.permission.retry")}
            </Button>
        );
    } else if (!state.supported) {
        body = copy("unsupported");
    } else if (state.status === "denied") {
        body = rationale ?? copy("denied");
        steps =
            instructions === undefined ? (
                <BrowserSteps
                    browser={browser ?? currentPermissionBrowser()}
                    name={copy("name")}
                    recheck={recheck}
                    text={text}
                />
            ) : (
                instructions
            );
        action = (
            <Button variant="secondary" onClick={() => void state.refresh()}>
                {recheck}
            </Button>
        );
    } else {
        body = rationale ?? copy("rationale");
        action = (
            <Button loading={state.isRequesting} onClick={() => void state.request()}>
                {allowLabel ?? text.t("tempest.permission.allow")}
            </Button>
        );
    }

    return (
        <section
            className={cn(styles.page, className)}
            style={style}
            aria-labelledby={headingId}
            data-status={state.error ? "error" : state.supported ? state.status : "unsupported"}
        >
            <div className={styles.card}>
                {resolvedIcon != null && resolvedIcon !== false && (
                    <div className={styles.icon}>{resolvedIcon}</div>
                )}
                <h2 id={headingId} className={styles.title}>
                    {heading}
                </h2>
                <p className={styles.description}>{body}</p>
                {steps}
                {action && <div className={styles.action}>{action}</div>}
            </div>
        </section>
    );
}

interface BrowserStepsProps {
    browser: PermissionBrowser;
    name: string;
    recheck: string;
    text: TempestText<PermissionPageKey>;
}

/**
 * The numbered steps to unblock a permission in one browser family.
 *
 * @param props - Family, permission name, re-check label and the text resolver.
 * @returns The titled ordered list.
 */
function BrowserSteps({ browser, name, recheck, text }: BrowserStepsProps) {
    return (
        <div className={styles.steps}>
            <p className={styles.stepsTitle}>{text.t("tempest.permission.howTo")}</p>
            <ol className={styles.list} data-browser={browser}>
                <li>{text.t(`tempest.permission.${browser}.1`, { permission: name })}</li>
                <li>{text.t(`tempest.permission.${browser}.2`, { permission: name })}</li>
                <li>{text.t("tempest.permission.back", { recheck })}</li>
            </ol>
        </div>
    );
}
