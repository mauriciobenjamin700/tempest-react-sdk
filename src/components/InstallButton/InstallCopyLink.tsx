import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { INSTALL_MESSAGES } from "@/i18n/messages/install";
import { useTempestText } from "@/i18n/use-tempest-text";
import { writeToClipboard } from "@/share/write-to-clipboard";
import styles from "./InstallButton.module.css";

/** Copy shown by {@link InstallCopyLink}. */
export interface InstallCopyLinkLabels {
    /** Button label before copying. Default `tempest.install.copy`. */
    copy: string;
    /** Button label after a successful copy. Default `tempest.install.copied`. */
    copied: string;
    /**
     * Shown next to the selected address when no copy path worked. Default
     * `tempest.install.copyManual`.
     */
    manual: string;
    /** Accessible name of the read-only address field. Default `tempest.install.copyField`. */
    field: string;
}

const COPIED_RESET_MS = 2000;

/** Props of {@link InstallCopyLink}. */
export interface InstallCopyLinkProps {
    /** Address to copy. Defaults to `window.location.href` at click time. */
    url?: string;
    /** Overrides for any of the default labels (`tempest.install.*` catalog keys). */
    labels?: Partial<InstallCopyLinkLabels>;
}

/**
 * "Copy link" button for leaving an app's embedded browser.
 *
 * Inside Instagram, WhatsApp or Facebook the page cannot be installed, and the
 * menu entry that reopens it in Safari is named differently by every app. Copying
 * the address and pasting it in the browser is the path that works in all of
 * them. When neither the Clipboard API nor `execCommand("copy")` succeeds — both
 * are blocked in some web views — the address appears in a read-only field,
 * already selected, so the system's own long-press copy finishes the job.
 *
 * Rendered by {@link defaultInstallHint} for the `"open-in-browser"` method.
 * Use it directly when you replace the hint with `renderHint`, passing `labels`
 * to translate it.
 *
 * @example
 * <InstallCopyLink labels={{ copy: "Copy link", copied: "Link copied" }} />
 */
export function InstallCopyLink({ url, labels }: InstallCopyLinkProps) {
    const { t } = useTempestText(INSTALL_MESSAGES);
    const text: InstallCopyLinkLabels = {
        copy: t("tempest.install.copy"),
        copied: t("tempest.install.copied"),
        manual: t("tempest.install.copyManual"),
        field: t("tempest.install.copyField"),
        ...labels,
    };
    const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
    const [manualUrl, setManualUrl] = useState<string>("");
    const fieldRef = useRef<HTMLInputElement | null>(null);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        return () => {
            if (timerRef.current !== null) clearTimeout(timerRef.current);
        };
    }, []);

    useEffect(() => {
        if (state !== "manual") return;
        fieldRef.current?.focus();
        fieldRef.current?.select();
    }, [state]);

    const handleClick = async (): Promise<void> => {
        const target = url ?? window.location.href;
        if (await writeToClipboard(target)) {
            setState("copied");
            if (timerRef.current !== null) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(() => setState("idle"), COPIED_RESET_MS);
            return;
        }
        setManualUrl(target);
        setState("manual");
    };

    return (
        <span className={styles.copyLink}>
            <Button variant="outline" size="xs" onClick={handleClick}>
                {state === "copied" ? text.copied : text.copy}
            </Button>
            <span role="status" className={styles.copyStatus}>
                {state === "copied" ? text.copied : null}
            </span>
            {state === "manual" ? (
                <>
                    <input
                        ref={fieldRef}
                        className={styles.copyField}
                        type="text"
                        readOnly
                        aria-label={text.field}
                        value={manualUrl}
                        onFocus={(event) => event.currentTarget.select()}
                    />
                    <span className={styles.copyManual}>{text.manual}</span>
                </>
            ) : null}
        </span>
    );
}
