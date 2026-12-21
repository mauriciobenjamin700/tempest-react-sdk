import type { ReactNode } from "react";
import type { DataTableRowKey } from "./row-columns";

export type SortDirection = "asc" | "desc";

export interface DataTableSort<T> {
    key: keyof T;
    direction: SortDirection;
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
 * Expandable rows: off, open state kept by the table, or open state owned by the
 * caller.
 *
 * Controlled `expandedKeys` with no `onExpandedChange` would be a toggle that
 * flips `aria-expanded` on nothing — the click goes nowhere and the row never
 * opens — so that pair comes together. `onExpandedChange` alone is fine: the table
 * keeps the state and reports it.
 */
export type DataTableExpandProps<T> =
    | {
          /** No expand column. */
          renderExpanded?: never;
          /** Nothing to open. */
          expandedKeys?: never;
          /** Nothing to report. */
          onExpandedChange?: never;
          /** Not used without `renderExpanded`. */
          expandLabel?: never;
      }
    | {
          /**
           * Detail of a row — a chart, a sublist — shown in a full-width row right
           * below it. Passing it prepends a toggle column (after the selection
           * one), a `<button>` with `aria-expanded`. Rows are identified by
           * `rowKey`: pass one that returns the record's id, or an open row follows
           * positions across pages and sorts.
           */
          renderExpanded: (row: T) => ReactNode;
          /** The table keeps which rows are open. */
          expandedKeys?: never;
          /** Called with the keys of every open row after a toggle. */
          onExpandedChange?: (keys: DataTableRowKey[]) => void;
          /** Accessible name of a row's toggle. Default `tempest.dataTable.expandRow`. */
          expandLabel?: (row: T) => string;
      }
    | {
          /** Detail of a row, shown in a full-width row right below it. */
          renderExpanded: (row: T) => ReactNode;
          /**
           * The open rows, controlled — keys as `rowKey` returns them, across every
           * page.
           */
          expandedKeys: readonly DataTableRowKey[];
          /** Receives the next set of open rows. Required, since nothing else acts on it. */
          onExpandedChange: (keys: DataTableRowKey[]) => void;
          /** Accessible name of a row's toggle. Default `tempest.dataTable.expandRow`. */
          expandLabel?: (row: T) => string;
      };
