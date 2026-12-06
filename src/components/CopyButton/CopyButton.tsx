import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/utils/cn";
import styles from "./CopyButton.module.css";
import { useTempestStrings } from "@/i18n/use-tempest-text";

/** Default labels, per locale, shown when no `children` are given. */
const STRINGS = {
    en: { copy: "Copy", copied: "Copied" },
    "pt-BR": { copy: "Copiar", copied: "Copiado" },
} as const;

export interface CopyButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    /** Text written to the clipboard when the button is clicked. */
    value: string;
    /** How long (ms) the "copied" state stays active before resetting. Defaults to 2000. */
    timeout?: number;
    /**
     * Optional label. Falls back to the `locale`'s "Copy" / "Copied" based on
     * state.
     */
    children?: ReactNode;
    /**
     * Language of the default label. Omitted, it follows the active
     * `I18nProvider` (`en`/`en-*` reads "Copy" / "Copied", any other locale
     * "Copiar" / "Copiado"); with no provider it stays `"en"`, the default this
     * button always had. Ignored when `children` are given.
     */
    locale?: "pt-BR" | "en";
    /** Called after a successful clipboard write. */
    onCopied?: () => void;
}

/**
 * Button that copies a string to the clipboard and shows a transient "copied"
 * state for `timeout` milliseconds.
 *
 * When `children` are provided they are rendered in both states; otherwise the
 * label toggles between the `locale`'s "Copy" and "Copied" (the provider's
 * language, or English with no provider — kept for compatibility; pass
 * `locale="pt-BR"` for "Copiar" / "Copiado"). The reset timer is cleared on
 * unmount to avoid setting state on an unmounted component.
 *
 * @tempest-limits empty-catch — `navigator.clipboard.writeText` rejects when the
 * page is not a secure context, when the document is not focused, or when the user
 * denied the permission. None of those are recoverable here and none deserve an
 * error surface: the button simply never enters the "copied" state, which is the
 * feedback the user needs.
 *
 * @example
 * <CopyButton value="npm i tempest-react-sdk" />
 * <CopyButton value={token} locale="pt-BR" />
 */
export function CopyButton({
    value,
    timeout = 2000,
    children,
    onCopied,
    locale: localeProp,
    className,
    onClick,
    ...props
}: CopyButtonProps) {
    const { strings } = useTempestStrings(localeProp, STRINGS, "tempest.copyButton", "en");
    const [copied, setCopied] = useState(false);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        return () => {
            if (timerRef.current !== null) clearTimeout(timerRef.current);
        };
    }, []);

    const handleClick = useCallback(
        async (event: React.MouseEvent<HTMLButtonElement>) => {
            onClick?.(event);
            try {
                await navigator.clipboard.writeText(value);
                setCopied(true);
                onCopied?.();
                if (timerRef.current !== null) clearTimeout(timerRef.current);
                timerRef.current = setTimeout(() => setCopied(false), timeout);
            } catch {
                /* empty */
            }
        },
        [value, timeout, onCopied, onClick],
    );

    return (
        <button
            type="button"
            className={cn(styles.button, copied && styles.copied, className)}
            data-copied={copied || undefined}
            onClick={handleClick}
            {...props}
        >
            {children ?? (copied ? strings.copied : strings.copy)}
        </button>
    );
}
