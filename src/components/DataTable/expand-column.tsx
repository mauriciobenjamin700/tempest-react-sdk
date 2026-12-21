import { ChevronRight } from "lucide-react";
import { useCallback, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import { cn } from "@/utils/cn";
import type { TableColumn } from "../Table";
import { VisuallyHidden } from "../VisuallyHidden";
import type { DataTableRowKey } from "./row-columns";
import styles from "./DataTable.module.css";

/** The Table column key of the built-in expand column. Not a field of any row. */
export const EXPAND_COLUMN_KEY = "__tempest_expand__";

/**
 * The id of a row's expanded region, which its toggle names in `aria-controls`.
 *
 * @param key - The row's key, as `rowKey` returns it.
 * @returns An id safe for the DOM.
 */
export function expandedRegionId(key: DataTableRowKey): string {
    return `tempest-row-detail-${String(key).replace(/[^\w-]/g, "_")}`;
}

/** What {@link useExpandedRows} returns. */
export interface ExpandedRows {
    /** Whether the row with this key is open. */
    isExpanded: (key: DataTableRowKey) => boolean;
    /** Open a closed row, close an open one, and report the next set. */
    toggle: (key: DataTableRowKey) => void;
}

/**
 * The open rows, controlled by `expandedKeys` or kept inside the table.
 *
 * Keyed by `rowKey`, like the selection, so an open row stays open while it
 * changes page or position — the server mode's sort and paging included — and
 * reopens when its page comes back.
 *
 * @param controlled - `expandedKeys`, or `undefined` to keep the state here.
 * @param onChange - Called with the next full set.
 * @returns The lookup and the toggle.
 */
export function useExpandedRows(
    controlled: readonly DataTableRowKey[] | undefined,
    onChange: ((keys: DataTableRowKey[]) => void) | undefined,
): ExpandedRows {
    const [internal, setInternal] = useState<readonly DataTableRowKey[]>([]);
    const keys = controlled ?? internal;

    const isExpanded = useCallback((key: DataTableRowKey) => keys.includes(key), [keys]);

    const toggle = useCallback(
        (key: DataTableRowKey) => {
            const next = keys.includes(key) ? keys.filter((item) => item !== key) : [...keys, key];
            if (controlled === undefined) setInternal(next);
            onChange?.(next);
        },
        [keys, controlled, onChange],
    );

    return { isExpanded, toggle };
}

/** What {@link expandColumn} needs from the table. */
export interface ExpandColumnInput<T> {
    /** Identity of a row on this page, by its index on the page. */
    keyOf: (row: T, pageIndex: number) => DataTableRowKey;
    /** The open rows. */
    expanded: ExpandedRows;
    /** Accessible heading of the column (visually hidden). */
    headerLabel: string;
    /** Accessible name of one row's toggle. */
    rowLabel: (row: T, pageIndex: number) => string;
}

/**
 * The toggle column that `renderExpanded` prepends to the data columns.
 *
 * The toggle is a real `<button>`, so `Enter` and `Space` work without a key
 * handler, and its click stops before the row's `onRowClick`, and it says its state with `aria-expanded`; its name stays the same
 * open or closed, because a name that flips between "expand" and "collapse"
 * announces the state twice. `aria-controls` is set only while the region
 * exists — pointing at an id that is not in the document is an ARIA error.
 *
 * @param input - Row identity, the open rows and the copy.
 * @returns A Table column whose key is no field of `T`.
 */
export function expandColumn<T>({
    keyOf,
    expanded,
    headerLabel,
    rowLabel,
}: ExpandColumnInput<T>): TableColumn<T> {
    return {
        key: EXPAND_COLUMN_KEY,
        width: "1%",
        className: styles.expandCell,
        header: <VisuallyHidden>{headerLabel}</VisuallyHidden>,
        render: (row: T, index: number): ReactNode => {
            const key = keyOf(row, index);
            const open = expanded.isExpanded(key);
            return (
                <button
                    type="button"
                    className={styles.expandButton}
                    aria-expanded={open}
                    aria-controls={open ? expandedRegionId(key) : undefined}
                    aria-label={rowLabel(row, index)}
                    onClick={(event: MouseEvent) => {
                        event.stopPropagation();
                        expanded.toggle(key);
                    }}
                >
                    <ChevronRight
                        size={16}
                        aria-hidden
                        className={cn(styles.expandIcon, open && styles.expandIconOpen)}
                    />
                </button>
            );
        },
    };
}
