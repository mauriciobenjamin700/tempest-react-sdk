/**
 * @tempest-limits file-lines, props-count, function-lines — the table does four jobs
 * a caller turns on independently — paging (pageSize, plus the optional size
 * selector onPageSizeChange/pageSizeOptions), search (searchable,
 * searchKeys), sort (initialSort) and inline edit (onCellChange, editLabels) — over
 * one row model (data, columns, rowKey, emptyMessage). The body is long because
 * those four share the derived-rows pipeline: filter, then sort, then page, then map
 * to cells, in that order and off the same memo.
 *
 * Each of the four also runs in a second mode, where the caller owns the work and
 * the table only reports intent: totalItems/page/onPageChange, search/onSearchChange,
 * sort/manualSort/onSortChange, loading/loadingRows. That doubles the props without
 * adding a fifth job — every manual prop short-circuits one stage of the same
 * pipeline.
 *
 * Around the row model sit the props that only decorate it: the selection and
 * actions columns (selectable/selectedKeys/onSelectionChange, rowActions), the
 * search box's copy and debounce, and the Table props forwarded as they are
 * (stackOnMobile, onRowClick, scrollLabel).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { DATA_TABLE_MESSAGES } from "@/i18n/messages/data-table";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import { isAbortLikeError } from "@/http/errors";
import { compareValues } from "@/utils/compare-values";
import { foldText } from "@/utils/fold-text";
import { usePagination } from "@/hooks";
import { useAnnounce } from "@/hooks/use-announce";
import { Table, type TableAlign, type TableColumn, type TablePriority } from "../Table";
import { Pagination } from "../Pagination";
import { SearchBar } from "../SearchBar";
import { EditableCell } from "./EditableCell";
import { LoadingRows } from "./LoadingRows";
import { useDevWarnings } from "./use-dev-warnings";
import { useSearchBox } from "./use-search-box";
import { actionsColumn, selectionColumn, type DataTableRowKey } from "./row-columns";
import type { CellCommitMove, DataTableEditLabels } from "./edit-labels";
import styles from "./DataTable.module.css";

export type { DataTableRowKey } from "./row-columns";

export type SortDirection = "asc" | "desc";

export interface DataTableSort<T> {
    key: keyof T;
    direction: SortDirection;
}

/** Input types an editable column can use. */
export type DataTableEditorType = "text" | "number" | "date" | "email" | "tel" | "url";

/** One accepted cell edit, handed to `onCellChange`. */
export interface DataTableCellChange<T> {
    /** The row as it was before the edit. */
    row: T;
    /** Which column changed. */
    key: keyof T;
    /** The parsed new value. */
    value: unknown;
    /** The value that was displayed before the edit. */
    previous: unknown;
    /** Index of the row in the full `data` array. */
    rowIndex: number;
}

/**
 * Column definition for {@link DataTable}. Extends the headless {@link Table}
 * column shape with a typed `key`, opt-in sorting, opt-in inline editing, and the
 * visual options that are forwarded to the underlying Table cell.
 */
export interface DataTableColumn<T> {
    /** Property of the row this column reads from. Doubles as the cell key. */
    key: keyof T;
    /** Column heading. */
    header: ReactNode;
    /** Custom cell renderer. Defaults to `String(row[key])`. */
    render?: (row: T) => ReactNode;
    /** Enable click-to-sort on this column's header. */
    sortable?: boolean;
    /** Text alignment forwarded to the Table cell. */
    align?: TableAlign;
    /** Responsive visibility priority forwarded to the Table cell. */
    priority?: TablePriority;
    /** Fixed column width forwarded to the Table cell. */
    width?: string | number;
    /** Extra class for this column's body cells, forwarded to the Table cell. */
    className?: string;
    /**
     * Let cells in this column be edited in place. Requires `onCellChange` on the
     * table; without it the column stays read-only.
     */
    editable?: boolean;
    /** Editor input type. Default `"text"`. */
    editorType?: DataTableEditorType;
    /** Text the editor opens with. Defaults to `String(value ?? "")`. */
    formatEdit?: (row: T) => string;
    /**
     * Turn the typed string into the stored value. Defaults to the trimmed string,
     * or `Number(raw)` when `editorType` is `"number"`.
     */
    parse?: (raw: string, row: T) => unknown;
    /** Return a message to reject the edit, or `null` to accept it. */
    validate?: (value: unknown, row: T) => string | null;
}

/** Everything a table needs regardless of who owns paging, sorting and searching. */
export interface DataTableBaseProps<T> extends HTMLAttributes<HTMLDivElement> {
    /**
     * The rows to work with.
     *
     * By default this is the **full** dataset and sorting, searching and paging
     * all happen in memory. Pass `totalItems` and it becomes the current page as
     * the server returned it, with those three delegated to the caller.
     */
    data: T[];
    /** Column definitions. */
    columns: DataTableColumn<T>[];
    /**
     * Rows per page. Default 10.
     *
     * Always read on every render, so it is already a controlled value; what turns
     * it into a user-facing choice is `onPageSizeChange` (see
     * {@link DataTablePageSizeProps}), which then makes it required.
     */
    pageSize?: number;
    /** Render a search input above the table. Default false. */
    searchable?: boolean;
    /**
     * Keys to match the search term against. When omitted, every column whose
     * value is a string or number is searched.
     *
     * The match ignores case **and accents**: "joao" finds "João".
     */
    searchKeys?: (keyof T)[];
    /** Placeholder of the search box. Default `"Buscar..."`. */
    searchPlaceholder?: string;
    /**
     * Accessible name of the search box. Default `tempest.dataTable.search`.
     *
     * A placeholder is not a label: it disappears on the first keystroke, and
     * several screen readers do not announce it at all.
     */
    searchLabel?: string;
    /**
     * Milliseconds of quiet before a keystroke becomes the search term. Default `0`.
     *
     * The box still shows every keystroke; only `onSearchChange` (and the
     * in-memory filter) wait. Set it in server mode so a search costs one request,
     * not one per letter.
     */
    searchDebounceMs?: number;
    /**
     * Initial sort applied before any header interaction. Read once, on mount —
     * pass `sort` instead when the order lives outside the table (the URL).
     */
    initialSort?: DataTableSort<T>;
    /** Stable key extractor for rows. Defaults to the row index. */
    rowKey?: (row: T, index: number) => DataTableRowKey;
    /**
     * Content of a trailing, right-aligned column — a `DropdownMenu`, a pair of
     * buttons. The column belongs to the table, not to a field of `T`, so it needs
     * no borrowed `key`; clicks inside it never reach `onRowClick`.
     */
    rowActions?: (row: T) => ReactNode;
    /** Accessible heading of the `rowActions` column (visually hidden). Default `tempest.dataTable.actions`. */
    rowActionsLabel?: string;
    /**
     * Below 768 px, render each row as a label/value card instead of a table that
     * scrolls sideways. Forwarded to {@link Table}; labels come from string headers.
     */
    stackOnMobile?: boolean;
    /** Called with the row when a row is clicked. Forwarded to {@link Table}. */
    onRowClick?: (row: T) => void;
    /** Accessible name of the horizontal scroll region. Forwarded to {@link Table}. */
    scrollLabel?: string;
    /** Content shown when no rows match. */
    emptyMessage?: ReactNode;
    /**
     * Persist an accepted cell edit. Return a promise: while it is pending the cell
     * already shows the new value, and a rejection rolls that back and surfaces the
     * error in the cell. Without this prop no column is editable.
     */
    onCellChange?: (change: DataTableCellChange<T>) => void | Promise<void>;
    /** Override the default copy of the editing affordances (`tempest.dataTable.*`). */
    editLabels?: Partial<DataTableEditLabels>;
    /**
     * A fetch is in flight.
     *
     * With rows already on screen they stay put, dimmed and `aria-busy`, so the
     * page does not jump under the cursor between pages. With no rows yet it
     * renders placeholder lines at full height, which is a different statement
     * from `emptyMessage`: "loading" and "there is nothing" are not the same
     * screen.
     */
    loading?: boolean;
}

/**
 * Paging, as one of the three shapes that actually work.
 *
 * These used to be three optional props, so the compiler accepted
 * `totalItems` with no `page` — a table whose pager moves an internal page while
 * `data` keeps showing page one. Every prop was optional on its own, so the only
 * place left to catch it was a `console.warn` in dev, in the browser, with the
 * component mounted. As a union the same mistake is a build error at the call
 * site, for free, everywhere.
 */
export type DataTablePagingProps =
    | {
          /** Not server mode. */
          totalItems?: never;
          /** The table owns the page. */
          page?: never;
          /** Nothing to report to. */
          onPageChange?: never;
      }
    | {
          /**
           * Total row count across every page — the `total` of a paginated envelope.
           *
           * Passing it switches the table to **server mode**: `data` is read as the
           * current page, the page count comes from this number instead of
           * `data.length`, and sorting and searching are delegated to the caller
           * (see `manualSort` / `manualSearch`, which are implied here). Pair it with
           * `page` and `onPageChange`.
           */
          totalItems?: never;
          /** Current page, 1-based. Controlled — required in server mode. */
          page: number;
          /** Called with the next page. Required whenever `page` is controlled. */
          onPageChange: (page: number) => void;
      }
    | {
          /**
           * Total row count across every page — the `total` of a paginated envelope.
           *
           * Passing it switches the table to **server mode**: `data` is read as the
           * current page, the page count comes from this number instead of
           * `data.length`, and sorting and searching are delegated to the caller
           * (see `manualSort` / `manualSearch`, which are implied here). `page` and
           * `onPageChange` come with it — the type says so, because a server-mode
           * table without them silently shows page one forever.
           */
          totalItems: number;
          /** Current page, 1-based. Controlled, and required in server mode. */
          page: number;
          /** Called with the next page. */
          onPageChange: (page: number) => void;
      };

/**
 * The items-per-page selector: owned by the caller, or absent.
 *
 * The footer is the SDK's own `Pagination`, which already renders a size
 * `<select>`; this is the channel that reaches it. Two shapes only, for the same
 * reason as {@link DataTablePagingProps}: `pageSizeOptions` with no
 * `onPageSizeChange` is a selector that changes nothing, and `onPageSizeChange`
 * with no `pageSize` is one whose choice never comes back — the table would keep
 * counting pages by the default 10 while the selector claims 50. Both are build
 * errors instead.
 */
export type DataTablePageSizeProps =
    | {
          /** No selector: `pageSize` is fixed by the caller. */
          onPageSizeChange?: never;
          /** Nothing to choose from. */
          pageSizeOptions?: never;
      }
    | {
          /** The size currently shown. Required, since the selector reports and you feed it back. */
          pageSize: number;
          /**
           * Called with the size the user picked. Passing it renders the selector in the
           * footer, and keeps the footer on screen even when everything fits on one page
           * — otherwise picking 100 for 40 rows would remove the only control that can
           * pick 10 again.
           *
           * The table also moves back to page 1 (through `onPageChange` when the page
           * is controlled), after this call. Page 7 of 10-per-page has no meaning at
           * 100-per-page, and 1 is the only page guaranteed to exist under the new size.
           */
          onPageSizeChange: (size: number) => void;
          /** Sizes offered. Default `[10, 25, 50, 100]`; the current `pageSize` is always included. */
          pageSizeOptions?: number[];
      };

/**
 * Sorting: delegated, and therefore reported, or neither.
 *
 * `manualSort` without `onSortChange` renders a header that moves its arrow and
 * changes nothing else — the arrow is a lie the compiler can now catch. A
 * controlled `sort` without `onSortChange` is the same lie from the other side:
 * the arrow can never move, because nobody hears the click.
 */
export type DataTableSortProps<T> =
    | {
          /** The table sorts the rows it has. */
          manualSort?: false;
          /** The table owns the sort state. */
          sort?: never;
          /** Called with the next sort state — `null` when the header cycles back to unsorted. */
          onSortChange?: (sort: DataTableSort<T> | null) => void;
      }
    | {
          /**
           * Sorting is the caller's job: clicking a header reports through
           * `onSortChange` and the rows are left in the order they arrived.
           *
           * Implied by `totalItems`, because sorting the page in memory would sort
           * *that page only* while the header claims the whole table is ordered.
           */
          manualSort?: boolean;
          /**
           * The current sort, controlled — `null` for unsorted. The header arrow
           * follows it on every render, so it tracks a sort that lives in the URL
           * through the back button, which `initialSort` (read once) cannot.
           */
          sort?: DataTableSort<T> | null;
          /** Where the click goes. Required, since nothing else acts on it. */
          onSortChange: (sort: DataTableSort<T> | null) => void;
      };

/**
 * Searching: delegated, and therefore reported, or neither.
 *
 * `manualSearch` without `onSearchChange` renders a search box that filters
 * nothing and tells nobody — the same shape of lie as a header arrow that turns
 * without sorting.
 *
 * Independent of the paging axis on purpose, and that leaves one gap this type
 * does not close: `totalItems` *implies* `manualSearch`, so a server-mode table
 * with `searchable` and no `onSearchChange` falls into the same hole without ever
 * writing `manualSearch`. Closing it means the search axis has to read the paging
 * axis, which crosses two three-member unions into nine and turns every mismatch
 * into a wall of candidate shapes. That case is a dev warning instead — the one
 * spot where runtime really is the cheaper check, and `use-dev-warnings.ts` says
 * so at the call site.
 */
export type DataTableSearchProps =
    | {
          /** The table filters the rows it has. */
          manualSearch?: false;
          /** The table owns the term. */
          search?: never;
          /** Called with the current search term (after `searchDebounceMs`, if set). */
          onSearchChange?: (term: string) => void;
      }
    | {
          /**
           * Searching is the caller's job: typing reports through `onSearchChange`
           * and the rows are left as they arrived.
           *
           * Implied by `totalItems`. Filtering the current page would hide the rows
           * that do not match *on this page* and show nothing for a term that only
           * matches on page three — an empty table that looks like "no results".
           */
          manualSearch?: boolean;
          /**
           * The current term, controlled. The box opens with it and follows it when
           * it changes from outside — `/produtos?busca=café` shows "café" in the
           * box, and so does the back button.
           */
          search?: string;
          /** Where the typing goes. Required, since nothing else acts on it. */
          onSearchChange: (term: string) => void;
      };

/**
 * Row selection: controlled, or absent.
 *
 * `selectable` with no `selectedKeys` would be a column of checkboxes that never
 * tick, and `selectedKeys` with no `onSelectionChange` a column that never
 * changes — so the three come together or not at all.
 */
export type DataTableSelectionProps<T> =
    | {
          /** No selection column. */
          selectable?: false;
          /** Nothing to select. */
          selectedKeys?: never;
          /** Nothing to report. */
          onSelectionChange?: never;
          /** Not used without `selectable`. */
          selectionLabel?: never;
          /** Not used without `selectable`. */
          selectAllLabel?: never;
      }
    | {
          /**
           * Prepend a checkbox column. Rows are identified by `rowKey` — pass one
           * that returns the record's id, or the selection follows positions and
           * moves to other records when the page or the sort changes.
           */
          selectable: true;
          /** The selected row keys, across every page. */
          selectedKeys: readonly DataTableRowKey[];
          /**
           * Receives the next full selection. The header checkbox adds or removes
           * the rows **on screen** and keeps the keys selected on other pages.
           */
          onSelectionChange: (keys: DataTableRowKey[]) => void;
          /** Accessible name of a row's checkbox. Default `tempest.dataTable.selectRow`. */
          selectionLabel?: (row: T) => string;
          /** Accessible name of the header checkbox. Default `tempest.dataTable.selectAll`. */
          selectAllLabel?: string;
      };

/**
 * The table's props: the shared half, plus one valid shape per axis — paging,
 * page size, sorting, searching and selection.
 */
export type DataTableProps<T> = DataTableBaseProps<T> &
    DataTablePagingProps &
    DataTablePageSizeProps &
    DataTableSortProps<T> &
    DataTableSearchProps &
    DataTableSelectionProps<T>;

/** Identity of one cell, stable across re-renders and pagination. */
function cellId(rowKeyValue: string | number, columnKey: PropertyKey): string {
    return `${String(rowKeyValue)}::${String(columnKey)}`;
}

function headerText<T>(column: DataTableColumn<T>): string {
    return typeof column.header === "string" ? column.header : String(column.key);
}

/**
 * Stateful, headless data table built on top of {@link Table}. Adds
 * client-side searching, click-to-sort columns, pagination and opt-in inline
 * editing while delegating all table markup to the underlying Table component.
 *
 * - Clicking a sortable header cycles asc → desc → unsorted.
 * - Search matches a substring across `searchKeys` (or every string/number
 *   column when not provided), ignoring case and accents.
 * - `selectable` prepends a checkbox column and `rowActions` appends an actions
 *   column; neither borrows a field of `T` for its `key`.
 * - Pagination is hidden when the result fits on a single page — unless
 *   `onPageSizeChange` is set, because the footer then carries the size selector.
 * - A column with `editable` renders a button that opens an inline editor;
 *   `Enter` commits, `Escape` discards, `Tab` walks to the next editable cell.
 *
 * Editing is strictly opt-in: with no `editable` column (or no `onCellChange`) the
 * rendered markup is byte-for-byte what it was before the feature existed, which
 * matters because the component is published.
 *
 * ## Optimistic, with a visible rollback
 *
 * An accepted edit is shown immediately and `onCellChange` runs in the background.
 * If it rejects, the cell returns to the old value **and** shows the reason as a
 * `role="alert"` tied to the cell. A silent revert is worse than no optimistic
 * update at all: the user watched their edit appear and has no reason to doubt it.
 *
 * The header memo depends on `columns`, `sort` and the editing state only:
 * `toggleSort` and the commit callbacks are recreated each render but always close
 * over the same setters, so including them would rebuild every header on every
 * render without changing behaviour. That is why `exhaustive-deps` is silenced on
 * that dependency array.
 */
export function DataTable<T>({
    data,
    columns,
    pageSize: pageSizeProp,
    searchable = false,
    searchKeys,
    searchPlaceholder,
    searchLabel,
    searchDebounceMs = 0,
    initialSort,
    rowKey = (_row, index) => index,
    rowActions,
    rowActionsLabel,
    stackOnMobile,
    onRowClick,
    scrollLabel,
    emptyMessage,
    onCellChange,
    editLabels,
    totalItems,
    page: controlledPage,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions,
    manualSort,
    sort: controlledSort,
    onSortChange,
    manualSearch,
    search: controlledSearch,
    onSearchChange,
    selectable,
    selectedKeys,
    onSelectionChange,
    selectionLabel,
    selectAllLabel,
    loading = false,
    className,
    ...rest
}: DataTableProps<T>) {
    const copy = useTempestText(DATA_TABLE_MESSAGES);
    const pageSize = pageSizeProp ?? 10;
    const [internalSearch, setInternalSearch] = useState<string>("");
    const [internalSort, setInternalSort] = useState<DataTableSort<T> | null>(initialSort ?? null);
    const search = controlledSearch ?? internalSearch;
    const sort = controlledSort === undefined ? internalSort : controlledSort;
    const { page: internalPage, setPage: setInternalPage } = usePagination(1, pageSize);
    const announce = useAnnounce();

    const serverMode = totalItems !== undefined;
    const sortIsManual = manualSort ?? serverMode;
    const searchIsManual = manualSearch ?? serverMode;
    const page = controlledPage ?? internalPage;

    const setPage = useCallback(
        (next: number) => {
            if (controlledPage === undefined) setInternalPage(next);
            onPageChange?.(next);
        },
        [controlledPage, setInternalPage, onPageChange],
    );

    /**
     * Report the new size, then return to page 1 unless already there.
     *
     * The size goes out first so a caller that batches both into one query key
     * (React batches the two updates of one event) fetches once, at the right size.
     */
    const changePageSize = useCallback(
        (next: number) => {
            onPageSizeChange?.(next);
            if (page !== 1) setPage(1);
        },
        [onPageSizeChange, page, setPage],
    );

    useDevWarnings({
        serverMode,
        controlledPage,
        onPageChange,
        pageSizeControlled: pageSizeProp !== undefined,
        onPageSizeChange,
        sortIsManual,
        hasSortableColumn: columns.some((column) => column.sortable),
        onSortChange,
        searchable,
        onSearchChange,
    });

    const [editing, setEditing] = useState<string | null>(null);
    const [refocus, setRefocus] = useState<string | null>(null);
    const [overrides, setOverrides] = useState<Record<string, unknown>>({});
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState<Record<string, boolean>>({});

    const labels = useMemo<DataTableEditLabels>(
        () => ({
            editCell: (column) => copy.t("tempest.dataTable.editCell", { column }),
            editor: (column, rowNumber) =>
                copy.t("tempest.dataTable.editor", { column, row: rowNumber }),
            saved: (column) => copy.t("tempest.dataTable.saved", { column }),
            saveFailed: (column) => copy.t("tempest.dataTable.saveFailed", { column }),
            ...editLabels,
        }),
        [copy, editLabels],
    );
    const editingEnabled = onCellChange !== undefined && columns.some((column) => column.editable);

    const effectiveSearchKeys = useMemo<(keyof T)[]>(() => {
        if (!searchable || searchIsManual) return [];
        if (searchKeys && searchKeys.length > 0) return searchKeys;
        return columns
            .filter((column) => {
                const sample = data.find((row) => row[column.key] != null);
                const value = sample ? sample[column.key] : undefined;
                return typeof value === "string" || typeof value === "number";
            })
            .map((column) => column.key);
    }, [searchable, searchIsManual, searchKeys, columns, data]);

    const filtered = useMemo<T[]>(() => {
        const term = foldText(search.trim());
        if (!term || !searchable || searchIsManual) return data;
        return data.filter((row) =>
            effectiveSearchKeys.some((key) => {
                const value = row[key];
                return value != null && foldText(String(value)).includes(term);
            }),
        );
    }, [data, search, searchable, searchIsManual, effectiveSearchKeys]);

    const sorted = useMemo<T[]>(() => {
        if (!sort || sortIsManual) return filtered;
        const factor = sort.direction === "asc" ? 1 : -1;
        return [...filtered].sort((a, b) => compareValues(a[sort.key], b[sort.key]) * factor);
    }, [filtered, sort, sortIsManual]);

    const rowCount = totalItems ?? sorted.length;
    const totalPages = Math.max(1, Math.ceil(rowCount / pageSize));

    /**
     * Clamp the current page when the dataset shrinks (e.g. after filtering).
     *
     * Skipped in server mode: `page` belongs to the caller there, and a clamp
     * fired against a `totalItems` that has not caught up with the new filter
     * yet would send them a page they did not ask for, mid-fetch.
     */
    useEffect(() => {
        if (!serverMode && page > totalPages) setPage(totalPages);
    }, [serverMode, page, totalPages, setPage]);

    const safePage = serverMode ? page : Math.min(page, totalPages);
    const pageRows = useMemo<T[]>(() => {
        if (serverMode) return sorted;
        const start = (safePage - 1) * pageSize;
        return sorted.slice(start, start + pageSize);
    }, [serverMode, sorted, safePage, pageSize]);

    function toggleSort(key: keyof T): void {
        const current = sort;
        const next: DataTableSort<T> | null =
            !current || current.key !== key
                ? { key, direction: "asc" }
                : current.direction === "asc"
                  ? { key, direction: "desc" }
                  : null;
        if (controlledSort === undefined) setInternalSort(next);
        onSortChange?.(next);
    }

    /**
     * Publish a search term: filter by it, go back to page 1, report it.
     *
     * Page 1 is written only when the table is not already there — in server mode
     * every write is a URL change, and a no-op `onPageChange(1)` per keystroke is
     * a history entry the user never asked for.
     */
    function commitSearch(term: string): void {
        if (controlledSearch === undefined) setInternalSearch(term);
        if (page !== 1) setPage(1);
        onSearchChange?.(term);
    }

    const searchBox = useSearchBox({
        applied: search,
        debounceMs: searchDebounceMs,
        onCommit: commitSearch,
    });

    const absoluteIndex = useCallback(
        (pageIndex: number) => (safePage - 1) * pageSize + pageIndex,
        [safePage, pageSize],
    );

    /**
     * Every editable cell on the page, row-major — the order `Tab` walks.
     *
     * Row-major and not column-major because a row is the record a user is
     * correcting; walking down a column would make them re-find their place on
     * every keystroke.
     */
    const editableCellIds = useMemo<string[]>(() => {
        if (!editingEnabled) return [];
        const ids: string[] = [];
        pageRows.forEach((row, index) => {
            const key = rowKey(row, absoluteIndex(index));
            for (const column of columns) {
                if (column.editable) ids.push(cellId(key, column.key));
            }
        });
        return ids;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editingEnabled, pageRows, columns, absoluteIndex]);

    const displayed = useCallback(
        (row: T, column: DataTableColumn<T>, id: string): unknown =>
            id in overrides ? overrides[id] : row[column.key],
        [overrides],
    );

    /**
     * Run the caller's `onCellChange` behind the optimistic update.
     *
     * A rejection that is an abort ({@link isAbortLikeError} — a
     * `SessionSupersededError` from `auth.api` or `withSession`, an
     * `AbortError`) reverts the cell and shows no message: it is not a failure
     * of the edit, and its `message` is not a sentence for this person (#895).
     *
     * Only the *success* is announced. The failure already renders as a
     * `role="alert"` inside the cell, which screen readers read on insertion —
     * announcing it again from the shared region would read it twice and put the
     * same text in the document twice.
     */
    const persist = useCallback(
        async (id: string, column: DataTableColumn<T>, change: DataTableCellChange<T>) => {
            setSaving((current) => ({ ...current, [id]: true }));
            try {
                await onCellChange?.(change);
                announce(labels.saved(headerText(column)));
            } catch (error) {
                setOverrides((current) => {
                    const next = { ...current };
                    delete next[id];
                    return next;
                });
                if (isAbortLikeError(error)) return;
                const message =
                    error instanceof Error && error.message
                        ? error.message
                        : labels.saveFailed(headerText(column));
                setErrors((current) => ({ ...current, [id]: message }));
            } finally {
                setSaving((current) => {
                    const next = { ...current };
                    delete next[id];
                    return next;
                });
            }
        },
        [onCellChange, announce, labels],
    );

    const moveFrom = useCallback(
        (id: string, move: CellCommitMove): void => {
            if (move === "none") {
                setEditing(null);
                setRefocus(id);
                return;
            }
            const index = editableCellIds.indexOf(id);
            const target = editableCellIds[index + (move === "next" ? 1 : -1)];
            if (target === undefined) {
                setEditing(null);
                setRefocus(id);
                return;
            }
            setEditing(target);
            setRefocus(null);
        },
        [editableCellIds],
    );

    /**
     * Parse, validate, stage optimistically, then save in the background.
     *
     * Validation runs before anything is staged, and a rejection leaves the editor
     * open with the message attached to the input — the user has to be able to fix
     * what they typed without retyping it.
     */
    const commit = useCallback(
        (
            row: T,
            column: DataTableColumn<T>,
            id: string,
            pageIndex: number,
            raw: string,
            move: CellCommitMove,
        ): void => {
            const previous = displayed(row, column, id);
            const currentText = column.formatEdit ? column.formatEdit(row) : String(previous ?? "");
            if (raw === currentText) {
                moveFrom(id, move);
                return;
            }

            const value = column.parse
                ? column.parse(raw, row)
                : column.editorType === "number"
                  ? Number(raw)
                  : raw.trim();

            const invalid = column.validate?.(value, row) ?? null;
            if (invalid) {
                setErrors((current) => ({ ...current, [id]: invalid }));
                return;
            }

            setErrors((current) => {
                const next = { ...current };
                delete next[id];
                return next;
            });
            setOverrides((current) => ({ ...current, [id]: value }));
            moveFrom(id, move);
            void persist(id, column, {
                row,
                key: column.key,
                value,
                previous,
                rowIndex: absoluteIndex(pageIndex),
            });
        },
        [displayed, moveFrom, persist, absoluteIndex],
    );

    const tableColumns = useMemo<TableColumn<T>[]>(
        () =>
            columns.map((column) => {
                const isSorted = sort?.key === column.key;
                const indicator = isSorted ? (sort?.direction === "asc" ? " ▲" : " ▼") : "";
                const header = column.sortable ? (
                    <button
                        type="button"
                        className={styles.sortButton}
                        onClick={() => toggleSort(column.key)}
                        aria-label={copy.t("tempest.dataTable.sortBy", {
                            column: headerText(column),
                        })}
                    >
                        {column.header}
                        <span className={styles.sortIndicator} aria-hidden>
                            {indicator}
                        </span>
                    </button>
                ) : (
                    column.header
                );

                const plainCell = (row: T): ReactNode => {
                    if (column.render) return column.render(row);
                    return (row[column.key] as ReactNode) ?? null;
                };

                /**
                 * Render an editable cell's content against the optimistic value.
                 *
                 * The row is shallow-patched rather than the value passed alongside it,
                 * because a column with a custom `render` (a `<Money>`, a badge) reads
                 * the row — handing it the stale row would show the old number under a
                 * cell the user just changed.
                 */
                const patchedCell = (row: T, value: unknown): ReactNode => {
                    const patched = { ...row, [column.key]: value } as T;
                    if (column.render) return column.render(patched);
                    return (patched[column.key] as ReactNode) ?? null;
                };

                const editable = editingEnabled && column.editable === true;

                return {
                    key: String(column.key),
                    header,
                    label: typeof column.header === "string" ? column.header : undefined,
                    align: column.align,
                    priority: column.priority,
                    width: column.width,
                    className: column.className,
                    render: editable
                        ? (row: T, index: number) => {
                              const id = cellId(rowKey(row, absoluteIndex(index)), column.key);
                              const value = displayed(row, column, id);
                              const text = column.formatEdit
                                  ? column.formatEdit(row)
                                  : String(value ?? "");
                              return (
                                  <EditableCell
                                      text={text}
                                      columnLabel={headerText(column)}
                                      rowNumber={index + 1}
                                      inputType={column.editorType ?? "text"}
                                      editing={editing === id}
                                      refocus={refocus === id}
                                      saving={saving[id] === true}
                                      error={errors[id] ?? null}
                                      errorId={`tempest-cell-error-${id.replace(/[^\w-]/g, "_")}`}
                                      labels={labels}
                                      onOpen={() => {
                                          setEditing(id);
                                          setRefocus(null);
                                      }}
                                      onCommit={(raw, move) =>
                                          commit(row, column, id, index, raw, move)
                                      }
                                      onCancel={() => {
                                          setEditing(null);
                                          setRefocus(id);
                                          setErrors((current) => {
                                              const next = { ...current };
                                              delete next[id];
                                              return next;
                                          });
                                      }}
                                  >
                                      {patchedCell(row, value)}
                                  </EditableCell>
                              );
                          }
                        : plainCell,
                };
            }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [
            columns,
            sort,
            editingEnabled,
            editing,
            refocus,
            saving,
            errors,
            labels,
            overrides,
            absoluteIndex,
            commit,
            copy,
        ],
    );

    const allColumns: TableColumn<T>[] = [
        ...(selectable && selectedKeys
            ? [
                  selectionColumn<T>({
                      pageRows,
                      keyOf: (row, index) => rowKey(row, absoluteIndex(index)),
                      selectedKeys,
                      onSelectionChange,
                      selectAllLabel: selectAllLabel ?? copy.t("tempest.dataTable.selectAll"),
                      rowLabel: (row, index) =>
                          selectionLabel
                              ? selectionLabel(row)
                              : copy.t("tempest.dataTable.selectRow", { row: index + 1 }),
                  }),
              ]
            : []),
        ...tableColumns,
        ...(rowActions
            ? [actionsColumn<T>(rowActions, rowActionsLabel ?? copy.t("tempest.dataTable.actions"))]
            : []),
    ];

    const showSkeleton = loading && pageRows.length === 0;

    return (
        <div className={cn(styles.wrapper, className)} {...rest}>
            {searchable && (
                <SearchBar
                    value={searchBox.draft}
                    onChange={searchBox.change}
                    placeholder={searchPlaceholder}
                    aria-label={searchLabel ?? copy.t("tempest.dataTable.search")}
                    wrapperClassName={styles.search}
                />
            )}
            <div
                className={cn(loading && !showSkeleton && styles.pending)}
                aria-busy={loading || undefined}
                data-testid="tempest-datatable-body"
            >
                {showSkeleton ? (
                    <LoadingRows columns={allColumns.length} rows={Math.min(pageSize, 8)} />
                ) : (
                    <Table
                        columns={allColumns}
                        data={pageRows}
                        rowKey={(row, index) => rowKey(row, absoluteIndex(index))}
                        emptyMessage={emptyMessage}
                        stackOnMobile={stackOnMobile}
                        onRowClick={onRowClick}
                        scrollLabel={scrollLabel}
                    />
                )}
            </div>
            {(totalPages > 1 || onPageSizeChange !== undefined) && (
                <Pagination
                    page={safePage}
                    totalPages={totalPages}
                    onPageChange={setPage}
                    totalItems={rowCount}
                    pageSize={pageSize}
                    pageSizeOptions={pageSizeOptions}
                    onPageSizeChange={onPageSizeChange && changePageSize}
                />
            )}
        </div>
    );
}
