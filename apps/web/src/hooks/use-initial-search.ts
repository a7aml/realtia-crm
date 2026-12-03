"use client";

import { useSearchParams } from "next/navigation";

/**
 * The `?search=` a list page was opened with (global-search.md §1, "View
 * all"): the list starts already searched for it.
 */
export function useInitialSearch(): string {
  return (useSearchParams().get("search") ?? "").slice(0, 100);
}
