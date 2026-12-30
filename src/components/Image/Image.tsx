import type { ImgHTMLAttributes, ReactNode } from "react";
import { useState } from "react";
import { cn } from "@/utils/cn";
import styles from "./Image.module.css";

export interface ImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> {
    /** Primary image source URL. Empty, `null` or `undefined` renders `fallback` directly without requesting an image. */
    src?: string | null;
    /** Fallback URL swapped in once on load error, or a ReactNode rendered in place of the `<img>` when `src` is missing or fails. */
    fallback?: string | ReactNode;
    /** Alternative text describing the image (required for accessibility). */
    alt: string;
    /** When true (default) uses native lazy loading; otherwise loads eagerly. */
    lazy?: boolean;
}

/**
 * Renders an `<img>` with native lazy loading and a one-shot fallback.
 *
 * When `src` is missing, `null`, or empty, the fallback is rendered directly
 * with no image request (or `null` when no fallback was given). On the first
 * load error a string `fallback` is swapped into `src`, guarded so a failing
 * fallback cannot loop the `onError` handler, while a `ReactNode` `fallback`
 * replaces the `<img>` element. The failure is remembered per `src`, so a new
 * `src` prop is rendered (and tried) as soon as it arrives, even after the
 * fallback took over.
 *
 * @param src - The primary image source URL.
 * @param fallback - Optional fallback URL or node used when `src` is missing or fails to load.
 * @param alt - Accessible alternative text for the image.
 * @param lazy - Whether to use `loading="lazy"` (default `true`).
 * @returns The rendered image element, the fallback node, or `null`.
 */
export function Image({
    src,
    fallback,
    alt,
    lazy = true,
    className,
    onError,
    ...props
}: ImageProps): ReactNode {
    const [failedSrc, setFailedSrc] = useState<string | undefined>(undefined);
    const hasSrc = typeof src === "string" && src.length > 0;
    const fallbackUrl = typeof fallback === "string" && fallback.length > 0 ? fallback : undefined;
    const hasFallbackNode =
        typeof fallback !== "string" &&
        fallback !== undefined &&
        fallback !== null &&
        fallback !== false;
    const hasFallback = fallbackUrl !== undefined || hasFallbackNode;

    if (!hasSrc) {
        if (fallbackUrl !== undefined) {
            return (
                <img
                    src={fallbackUrl}
                    alt={alt}
                    loading={lazy ? "lazy" : "eager"}
                    className={cn(styles.image, className)}
                    onError={onError}
                    {...props}
                />
            );
        }
        return hasFallbackNode ? fallback : null;
    }

    const failed = failedSrc === src;
    if (failed && hasFallbackNode) {
        return fallback;
    }

    const currentSrc = fallbackUrl !== undefined && failed ? fallbackUrl : src;

    return (
        <img
            src={currentSrc}
            alt={alt}
            loading={lazy ? "lazy" : "eager"}
            className={cn(styles.image, className)}
            onError={(event) => {
                if (hasFallback && failedSrc !== src) {
                    setFailedSrc(src);
                }
                onError?.(event);
            }}
            {...props}
        />
    );
}
