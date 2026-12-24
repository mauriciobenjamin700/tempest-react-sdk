import type { PERMISSION_PAGE_MESSAGES } from "@/i18n/messages/permission-page";
import type { TempestText } from "@/i18n/use-tempest-text";
import type { PermissionBrowser } from "./browser-family";
import styles from "./PermissionPage.module.css";

type PermissionPageKey = keyof (typeof PERMISSION_PAGE_MESSAGES)["en"];

/** Props of {@link BrowserSteps}. */
export interface BrowserStepsProps {
    browser: PermissionBrowser;
    name: string;
    recheck: string;
    t: TempestText<PermissionPageKey>["t"];
}

/**
 * The numbered steps to unblock a permission in one browser family.
 *
 * @param props - Family, permission name, re-check label and the text resolver.
 * @returns The titled ordered list.
 */
export function BrowserSteps({ browser, name, recheck, t }: BrowserStepsProps) {
    return (
        <div className={styles.steps}>
            <p className={styles.stepsTitle}>{t("tempest.permission.howTo")}</p>
            <ol className={styles.list} data-browser={browser}>
                <li>{t(`tempest.permission.${browser}.1`, { permission: name })}</li>
                <li>{t(`tempest.permission.${browser}.2`, { permission: name })}</li>
                <li>{t("tempest.permission.back", { recheck })}</li>
            </ol>
        </div>
    );
}
