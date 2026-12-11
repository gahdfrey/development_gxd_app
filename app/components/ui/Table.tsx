"use client";

import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  ColumnDef,
  SortingState,
} from "@tanstack/react-table";
import { useState, useEffect } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/20/solid";

interface TableProps<T> {
  data: T[];
  // Columns hold different value types (string, number, Date…); TanStack's
  // ColumnDef is invariant in its value type, so a mixed list needs `any` here.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  columns: ColumnDef<T, any>[];
  searchable?: boolean;
  searchPlaceholder?: string;
  onSearchChange?: (search: string) => void;
  /**
   * Pass when the server pages the rows (lib/pagination.ts): `data` is then
   * just the current page and the pager drives `onPageChange` instead.
   */
  serverPagination?: {
    pageIndex: number;
    pageCount: number;
    onPageChange: (pageIndex: number) => void;
  };
}

export default function Table<T>({
  data,
  columns,
  searchable = false,
  searchPlaceholder = "Search...",
  onSearchChange,
  serverPagination,
}: TableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (!searchable || !onSearchChange) return;
    const timer = setTimeout(() => {
      onSearchChange(searchQuery);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery, searchable, onSearchChange]);

  // TanStack Table's instance can't be memoised by the React Compiler; it
  // skips this component, which is expected.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 7 } },
    // In server mode every row of `data` is shown; the server did the paging.
    manualPagination: !!serverPagination,
  });

  // Back to the first page whenever the rows change (e.g. a new filter).
  useEffect(() => {
    if (!serverPagination) table.setPageIndex(0);
  }, [data, table, serverPagination]);

  const pageIndex = serverPagination?.pageIndex ?? table.getState().pagination.pageIndex;
  const pageCount = serverPagination?.pageCount ?? table.getPageCount();
  const canPrevious = serverPagination ? pageIndex > 0 : table.getCanPreviousPage();
  const canNext = serverPagination ? pageIndex < pageCount - 1 : table.getCanNextPage();
  const goPrevious = () =>
    serverPagination ? serverPagination.onPageChange(pageIndex - 1) : table.previousPage();
  const goNext = () =>
    serverPagination ? serverPagination.onPageChange(pageIndex + 1) : table.nextPage();

  return (
    <div className="flex flex-col gap-4">
      {searchable && (
        <div className="relative w-full sm:w-64">
          <input
            type="text"
            placeholder={searchPlaceholder}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 pr-10 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 w-full"
          />
          <svg
            className="absolute left-3 top-2.5 h-5 w-5 text-gray-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-2.5 text-gray-400 hover:text-gray-600"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-gray-200 shadow-sm">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap cursor-pointer hover:bg-gray-100 transition-colors"
                    onClick={header.column.getToggleSortingHandler()}
                  >
                    <div className="flex items-center gap-2">
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )}
                      {({ asc: " 🔼", desc: " 🔽" } as Record<string, string>)[
                        header.column.getIsSorted() as string
                      ] ?? null}
                    </div>
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className="hover:bg-gray-50 transition-colors">
                {row.getVisibleCells().map((cell) => (
                  <td
                    key={cell.id}
                    // Cells are title-cased for display, except emails,
                    // which must show exactly as they are typed to sign in.
                    className={`px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-sm text-gray-900 ${
                      /email/i.test(cell.column.id) ? "" : "capitalize"
                    }`}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-2">
        <div className="flex items-center gap-2">
          <button
            className="p-2 rounded-md border border-gray-300 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={goPrevious}
            disabled={!canPrevious}
          >
            <ChevronLeftIcon className="w-5 h-5 text-gray-600" />
          </button>
          <button
            className="p-2 rounded-md border border-gray-300 hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={goNext}
            disabled={!canNext}
          >
            <ChevronRightIcon className="w-5 h-5 text-gray-600" />
          </button>
        </div>
        <span className="text-sm text-gray-700">
          Page{" "}
          <span className="font-medium">
            {pageIndex + 1}
          </span>
          {" of "}
          <span className="font-medium">{Math.max(pageCount, 1)}</span>
        </span>
      </div>
    </div>
  );
}
