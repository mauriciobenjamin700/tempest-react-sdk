import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { cn } from "@/utils/cn";
import styles from "./Avatar.module.css";

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";
export type AvatarStatus = "online" | "offline" | "busy";

export interface AvatarProps {
    /** Image URL. `null`, `undefined`, or an empty string skips the image request and shows `fallback` or initials. */
    src?: string | null;
    alt?: string;
    name?: string;
    /** Custom node rendered instead of initials when there is no usable image. */
    fallback?: ReactNode;
    size?: AvatarSize;
    status?: AvatarStatus;
    className?: string;
    onClick?: () => void;
}

function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0]!.slice(0, 2);
    return `${parts[0]!.charAt(0)}${parts[parts.length - 1]!.charAt(0)}`;
}

/**
 * Round avatar. Falls back to `fallback` (when provided) or colored initials
 * when the image fails to load or no `src` is provided. Optional status dot in
 * the bottom-right corner.
 *
 * The failure is remembered per URL, not as a flag: a new `src` is tried
 * again, while returning to the URL that just failed keeps the fallback instead
 * of re-requesting it.
 */
export function Avatar({
    src,
    alt,
    name = "",
    fallback,
    size = "md",
    status,
    className,
    onClick,
}: AvatarProps) {
    const [failedSrc, setFailedSrc] = useState<string | undefined>(undefined);
    const initials = useMemo(() => getInitials(name), [name]);

    const showImage = Boolean(src) && src !== failedSrc;
    const hasFallback = fallback !== undefined && fallback !== null && fallback !== false;
    const role = onClick ? "button" : undefined;
    const tabIndex = onClick ? 0 : undefined;

    return (
        <span
            className={cn(styles.avatar, styles[size], status && styles.status, className)}
            role={role}
            tabIndex={tabIndex}
            onClick={onClick}
            onKeyDown={
                onClick
                    ? (event) => {
                          if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              onClick();
                          }
                      }
                    : undefined
            }
        >
            {showImage && src ? (
                <img
                    src={src}
                    alt={alt ?? name}
                    className={styles.image}
                    onError={() => setFailedSrc(src)}
                />
            ) : (
                <span aria-label={alt ?? name}>{hasFallback ? fallback : initials}</span>
            )}
            {status && <span className={cn(styles.dot, styles[status])} aria-hidden />}
        </span>
    );
}
