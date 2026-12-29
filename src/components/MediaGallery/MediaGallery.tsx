/**
 * @tempest-limits props-count — items, controlled/uncontrolled index, aspectRatio,
 * objectFit, fetchPriority, openLightboxOnZoom, overlay slots and label overrides
 * form the complete media gallery contract over Lightbox.
 */
import { Maximize2 } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Lightbox } from "@/components/Lightbox";
import { MEDIA_GALLERY_MESSAGES } from "@/i18n/messages/media-gallery";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import styles from "./MediaGallery.module.css";

/** One media entry rendered by {@link MediaGallery}. */
export interface MediaGalleryItem {
    /** Full-size image URL. */
    src: string;
    /** Optional thumbnail URL for the strip. Falls back to `src`. */
    thumbnail?: string;
    /** Accessible alternative text. */
    alt: string;
    /** Intrinsic image width for layout stability. */
    width?: number;
    /** Intrinsic image height for layout stability. */
    height?: number;
    /** Optional caption forwarded to `Lightbox`. */
    caption?: string;
}

/** Optional overlay slots rendered around the main stage without coupling domain badges. */
export interface MediaGalleryOverlays {
    topLeft?: ReactNode;
    topRight?: ReactNode;
    bottomLeft?: ReactNode;
}

export interface MediaGalleryProps {
    /** Images displayed in the gallery. */
    items: readonly MediaGalleryItem[];
    /** Controlled active image index. */
    index?: number;
    /** Initial index for uncontrolled usage. Default `0`. */
    defaultIndex?: number;
    /** Called when the active image changes (via thumbnail or `Lightbox`). */
    onIndexChange?: (index: number) => void;
    /** CSS aspect-ratio for the main stage (e.g. `"4 / 3"`, `"1 / 1"`). Default `"4 / 3"`. */
    aspectRatio?: string;
    /** CSS `object-fit` for the main image. Default `"contain"`. */
    objectFit?: CSSProperties["objectFit"];
    /** Browser fetch priority hint for the main image (useful for LCP). */
    fetchPriority?: "high" | "low" | "auto";
    /** Open the SDK `Lightbox` when clicking the zoom button or main image. Default `true`. */
    openLightboxOnZoom?: boolean;
    /** Optional overlay slots anchored over the main stage. */
    overlays?: MediaGalleryOverlays;
    /** Custom placeholder rendered when `items` is empty. */
    emptyFallback?: ReactNode;
    /** Override for `tempest.mediaGallery.empty`. */
    emptyLabel?: string;
    /** Override for `tempest.mediaGallery.zoom`. */
    zoomLabel?: string;
    className?: string;
}

/**
 * Product / listing media gallery with side thumbnails on desktop, horizontal
 * scrolling strip on mobile, `1 / N` counter, optional overlay slots and
 * built-in `Lightbox` zoom integration.
 *
 * When only one item is provided, both the thumbnail strip and the `1 / 1`
 * counter are hidden so the layout never reserves an empty column.
 */
export function MediaGallery({
    items,
    index: indexProp,
    defaultIndex = 0,
    onIndexChange,
    aspectRatio = "4 / 3",
    objectFit = "contain",
    fetchPriority,
    openLightboxOnZoom = true,
    overlays,
    emptyFallback,
    emptyLabel: emptyLabelProp,
    zoomLabel: zoomLabelProp,
    className,
}: MediaGalleryProps) {
    const text = useTempestText(MEDIA_GALLERY_MESSAGES);
    const emptyLabel = emptyLabelProp ?? text.t("tempest.mediaGallery.empty");
    const zoomLabel = zoomLabelProp ?? text.t("tempest.mediaGallery.zoom");
    const [uncontrolledIndex, setUncontrolledIndex] = useState<number>(defaultIndex);
    const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);

    if (items.length === 0) {
        return (
            <div
                className={cn(styles.empty, className)}
                style={{ aspectRatio }}
                role="img"
                aria-label={emptyLabel}
            >
                {emptyFallback ?? <span className={styles.emptyText}>{emptyLabel}</span>}
            </div>
        );
    }

    const isControlled = indexProp !== undefined;
    const rawIndex = isControlled ? indexProp : uncontrolledIndex;
    const activeIndex = Math.min(Math.max(rawIndex, 0), items.length - 1);
    const activeItem = items[activeIndex];
    const hasMultiple = items.length > 1;

    const selectIndex = (next: number): void => {
        const clamped = Math.min(Math.max(next, 0), items.length - 1);
        if (!isControlled) setUncontrolledIndex(clamped);
        onIndexChange?.(clamped);
    };

    const handleZoom = (): void => {
        if (openLightboxOnZoom) setLightboxOpen(true);
    };

    const stageStyle = {
        aspectRatio,
    } as CSSProperties;

    return (
        <div className={cn(styles.root, !hasMultiple && styles.single, className)}>
            {hasMultiple && (
                <div
                    className={styles.thumbs}
                    role="list"
                    aria-label={text.t("tempest.mediaGallery.thumbnails")}
                >
                    {items.map((item, idx) => {
                        const isActive = idx === activeIndex;
                        return (
                            <button
                                key={`${item.src}-${idx}`}
                                type="button"
                                className={cn(styles.thumb, isActive && styles.thumbActive)}
                                aria-current={isActive ? "true" : undefined}
                                aria-label={text.t("tempest.mediaGallery.select", {
                                    index: idx + 1,
                                    total: items.length,
                                })}
                                onClick={() => selectIndex(idx)}
                            >
                                <img
                                    src={item.thumbnail ?? item.src}
                                    alt={item.alt}
                                    className={styles.thumbImg}
                                    loading="lazy"
                                />
                            </button>
                        );
                    })}
                </div>
            )}

            <div className={styles.stage} style={stageStyle}>
                {openLightboxOnZoom ? (
                    <button
                        type="button"
                        className={styles.stageTrigger}
                        aria-label={zoomLabel}
                        onClick={handleZoom}
                    >
                        <img
                            src={activeItem.src}
                            alt={activeItem.alt}
                            width={activeItem.width}
                            height={activeItem.height}
                            fetchPriority={fetchPriority}
                            className={styles.mainImg}
                            style={{ objectFit }}
                        />
                    </button>
                ) : (
                    <img
                        src={activeItem.src}
                        alt={activeItem.alt}
                        width={activeItem.width}
                        height={activeItem.height}
                        fetchPriority={fetchPriority}
                        className={styles.mainImg}
                        style={{ objectFit }}
                    />
                )}

                {overlays?.topLeft && <div className={styles.topLeft}>{overlays.topLeft}</div>}
                {overlays?.topRight && <div className={styles.topRight}>{overlays.topRight}</div>}
                {overlays?.bottomLeft && (
                    <div className={styles.bottomLeft}>{overlays.bottomLeft}</div>
                )}

                {hasMultiple && (
                    <span className={styles.counter} aria-live="polite">
                        {activeIndex + 1} / {items.length}
                    </span>
                )}

                {openLightboxOnZoom && (
                    <button
                        type="button"
                        className={styles.zoomButton}
                        aria-label={zoomLabel}
                        onClick={handleZoom}
                    >
                        <Maximize2 size={16} aria-hidden="true" />
                    </button>
                )}
            </div>

            {openLightboxOnZoom && (
                <Lightbox
                    items={items.map((item) => ({
                        src: item.src,
                        alt: item.alt,
                        thumbnail: item.thumbnail,
                        caption: item.caption,
                    }))}
                    open={lightboxOpen}
                    index={activeIndex}
                    onIndexChange={selectIndex}
                    onClose={() => setLightboxOpen(false)}
                />
            )}
        </div>
    );
}
