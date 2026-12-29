/**
 * @tempest-limits props-count — lines, expandable, threshold, expanded, defaultExpanded,
 * onExpandedChange, expandLabel, collapseLabel and preserveLineBreaks form one
 * cohesive clamp-and-expand control without forcing a wrapper component.
 */
import { useId, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { TRUNCATE_TEXT_MESSAGES } from "@/i18n/messages/truncate-text";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import styles from "./TruncateText.module.css";

export interface TruncateTextProps extends HTMLAttributes<HTMLDivElement> {
    /** Maximum number of lines to show before clamping. Defaults to 1. */
    lines?: number;
    /** Show an accessible expand/collapse button when text exceeds `threshold`. Default `false`. */
    expandable?: boolean;
    /**
     * Character count threshold required before rendering the expand toggle when
     * `children` is a string. Default `320`.
     */
    threshold?: number;
    /** Initial expanded state for uncontrolled usage. Default `false`. */
    defaultExpanded?: boolean;
    /** Controlled expanded state. */
    expanded?: boolean;
    /** Called when the user toggles expansion. */
    onExpandedChange?: (expanded: boolean) => void;
    /** Custom label for the expand action. Default `tempest.truncateText.expand`. */
    expandLabel?: string;
    /** Custom label for the collapse action. Default `tempest.truncateText.collapse`. */
    collapseLabel?: string;
    /** Preserve explicit newline characters using `white-space: pre-line`. Default `false`. */
    preserveLineBreaks?: boolean;
    /** Content to clamp. */
    children: ReactNode;
}

/**
 * Clamp text to a fixed number of lines using CSS line-clamp, adding an
 * ellipsis on overflow. The line count is driven by the
 * `--tempest-clamp-lines` custom property.
 *
 * When `expandable` is enabled and the string content is longer than
 * `threshold` characters, an accessible button toggles between the clamped and
 * full text while exposing `aria-expanded` and `aria-controls`.
 *
 * @example
 * <TruncateText lines={3} expandable preserveLineBreaks>{longDescription}</TruncateText>
 */
export function TruncateText({
    lines = 1,
    expandable = false,
    threshold = 320,
    defaultExpanded = false,
    expanded: expandedProp,
    onExpandedChange,
    expandLabel,
    collapseLabel,
    preserveLineBreaks = false,
    id,
    className,
    style,
    children,
    ...props
}: TruncateTextProps) {
    const generatedId = useId();
    const contentId = id ?? generatedId;
    const text = useTempestText(TRUNCATE_TEXT_MESSAGES);
    const [uncontrolledExpanded, setUncontrolledExpanded] = useState<boolean>(defaultExpanded);

    const isControlled = expandedProp !== undefined;
    const isExpanded = isControlled ? expandedProp : uncontrolledExpanded;
    const canExpand = expandable && typeof children === "string" && children.length > threshold;

    const mergedStyle = (
        isExpanded && canExpand
            ? style
            : {
                  ...style,
                  "--tempest-clamp-lines": lines,
              }
    ) as CSSProperties;

    const handleToggle = (): void => {
        const next = !isExpanded;
        if (!isControlled) setUncontrolledExpanded(next);
        onExpandedChange?.(next);
    };

    const content = (
        <div
            id={canExpand ? contentId : id}
            className={cn(
                !(isExpanded && canExpand) && styles.clamp,
                preserveLineBreaks && styles.preLine,
                className,
            )}
            style={mergedStyle}
            {...props}
        >
            {children}
        </div>
    );

    if (!canExpand) {
        return content;
    }

    return (
        <div className={styles.wrapper}>
            {content}
            <button
                type="button"
                className={styles.toggle}
                aria-expanded={isExpanded}
                aria-controls={contentId}
                onClick={handleToggle}
            >
                {isExpanded
                    ? (collapseLabel ?? text.t("tempest.truncateText.collapse"))
                    : (expandLabel ?? text.t("tempest.truncateText.expand"))}
            </button>
        </div>
    );
}
