import type { ReactElement } from "react";
import { ResponsiveContainer } from "recharts";
import { EmptyState } from "@/components/EmptyState";
import { Skeleton } from "@/components/Skeleton";
import { CHARTS_MESSAGES } from "@/i18n/messages/charts";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import type { ChartStateProps } from "./types";

/** Props for {@link ChartFrame}. */
export interface ChartFrameProps extends ChartStateProps {
    /** Whether the chart has no rows to plot. */
    empty: boolean;
    /** Chart height in pixels; the loading and empty boxes take it too. */
    height: number;
    /** Fixed width in pixels; without it the chart fills its parent. */
    width?: number;
    /** Extra class name applied to the wrapper. */
    className?: string;
    /** The recharts chart element. */
    children: ReactElement;
}

/**
 * The box every chart renders into: the chart itself, a skeleton while
 * `loading`, or the empty state when there is no row to plot.
 *
 * Internal. The three branches share the wrapper and the size, so switching from
 * loading to data to empty moves nothing else on the page: the skeleton and the
 * empty box take the chart's `height`, and its `width` when fixed. Without a
 * `width`, the chart is wrapped in a `ResponsiveContainer` that fills the parent.
 *
 * @param props - See {@link ChartFrameProps}.
 * @returns The wrapper with the branch that applies.
 */
export function ChartFrame({
    empty,
    loading = false,
    emptyState,
    height,
    width,
    className,
    children,
}: ChartFrameProps) {
    const text = useTempestText(CHARTS_MESSAGES);

    if (loading) {
        return (
            <div
                className={cn(className)}
                role="status"
                aria-busy="true"
                aria-label={text.t("tempest.charts.loading")}
            >
                <Skeleton width={width ?? "100%"} height={height} />
            </div>
        );
    }

    if (empty) {
        return (
            <div
                className={cn(className)}
                style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                    width,
                    height,
                }}
            >
                {emptyState ?? <EmptyState title={text.t("tempest.charts.empty")} />}
            </div>
        );
    }

    return (
        <div className={cn(className)}>
            {width !== undefined ? (
                children
            ) : (
                <ResponsiveContainer width="100%" height={height}>
                    {children}
                </ResponsiveContainer>
            )}
        </div>
    );
}
