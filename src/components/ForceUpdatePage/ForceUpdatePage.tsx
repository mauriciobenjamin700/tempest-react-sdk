/**
 * @tempest-limits props-count — the native SDK's `ForceUpdatePage` props minus the
 * store-only ones (`storeUrl`, `preferOta`); parity with the other platform is the API.
 */
import { useState } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { Download } from "lucide-react";
import { FORCE_UPDATE_PAGE_MESSAGES } from "@/i18n/messages/status-pages";
import { useTempestText } from "@/i18n/use-tempest-text";
import { Button } from "../Button";
import { StatusPage } from "../StatusPage";
import type { StatusPageHeadingLevel } from "../StatusPage";

export interface ForceUpdatePageProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
    /** Heading. Default `tempest.forceUpdate.title` ("Atualização necessária" / "Update required"). */
    title?: ReactNode;
    /** Sentence under the heading. Default `tempest.forceUpdate.description`. */
    description?: ReactNode;
    /** Icon above the heading. Default a download icon; `null` hides it. */
    icon?: ReactNode;
    /** The lowest version allowed, shown as "Mínima: …". */
    minimumVersion?: string;
    /** The version running, shown as "Atual: …". The web has no build version to read on its own. */
    currentVersion?: string;
    /** Update label. Default `tempest.forceUpdate.update` ("Atualizar" / "Update"). */
    updateLabel?: string;
    /** Dismiss label. Default `tempest.forceUpdate.dismiss` ("Agora não" / "Not now"). */
    dismissLabel?: string;
    /** Offer "Agora não" (with `onDismiss`). Default `false`: the page blocks until the update. */
    dismissible?: boolean;
    /** Called by "Agora não". The button shows only with `dismissible` and this set. */
    onDismiss?: () => void;
    /**
     * The update. Default `window.location.reload()`. With a service worker, pass
     * `applyUpdate` from `useServiceWorkerUpdate` **only while `updateAvailable`**:
     * with no worker waiting it is a no-op, and the button would do nothing. The
     * button shows a spinner while a returned promise is pending.
     */
    onUpdate?: () => void | Promise<void>;
    /** Called when `onUpdate` throws or rejects. */
    onError?: (error: unknown) => void;
    /** Root element; see `StatusPage`'s `as`. Default `"main"`, or `"div"` inside `AppShell`. */
    as?: "main" | "div";
    /** Heading level of the title. Default `1`; lower it when the page is embedded under another `<h1>`. */
    headingLevel?: StatusPageHeadingLevel;
}

/**
 * The page that asks for an update before the app goes on — a deploy the running
 * bundle is too old for.
 *
 * Same name, props and defaults as `ForceUpdatePage` in `tempest-react-native-sdk`,
 * minus what only a store app has: there "update" opens the App Store or Play Store
 * (`storeUrl`) or applies an OTA bundle (`preferOta`); on the web it is a reload,
 * or the service worker's `applyUpdate`. Decide when to show it with
 * {@link compareVersions}. Blocking by default: render it instead of the app;
 * `dismissible` adds "Agora não" for a soft prompt.
 *
 * @example
 * const { updateAvailable, applyUpdate } = useServiceWorkerUpdate({ url: "/sw.js" });
 * if (compareVersions(APP_VERSION, config.minimumVersion) < 0) {
 *     return (
 *         <ForceUpdatePage
 *             currentVersion={APP_VERSION}
 *             minimumVersion={config.minimumVersion}
 *             onUpdate={updateAvailable ? applyUpdate : undefined}
 *         />
 *     );
 * }
 */
export function ForceUpdatePage({
    title,
    description,
    icon,
    minimumVersion,
    currentVersion,
    updateLabel,
    dismissLabel,
    dismissible = false,
    onDismiss,
    onUpdate,
    onError,
    ...props
}: ForceUpdatePageProps): ReactNode {
    const text = useTempestText(FORCE_UPDATE_PAGE_MESSAGES);
    const [updating, setUpdating] = useState<boolean>(false);
    const update = async (): Promise<void> => {
        if (!onUpdate) {
            window.location.reload();
            return;
        }
        setUpdating(true);
        try {
            await onUpdate();
        } catch (error) {
            onError?.(error);
        } finally {
            setUpdating(false);
        }
    };
    const versions = [
        currentVersion ? text.t("tempest.forceUpdate.current", { version: currentVersion }) : null,
        minimumVersion ? text.t("tempest.forceUpdate.minimum", { version: minimumVersion }) : null,
    ].filter((line): line is string => line !== null);
    return (
        <StatusPage
            {...props}
            icon={icon === undefined ? <Download /> : icon}
            title={title ?? text.t("tempest.forceUpdate.title")}
            description={
                description === undefined ? text.t("tempest.forceUpdate.description") : description
            }
            meta={versions.length > 0 ? versions.join(" · ") : undefined}
            actions={
                <>
                    <Button loading={updating} onClick={() => void update()}>
                        {updateLabel ?? text.t("tempest.forceUpdate.update")}
                    </Button>
                    {dismissible && onDismiss && (
                        <Button variant="secondary" onClick={onDismiss}>
                            {dismissLabel ?? text.t("tempest.forceUpdate.dismiss")}
                        </Button>
                    )}
                </>
            }
        />
    );
}
