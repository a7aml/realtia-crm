import { flexRender, type Header } from "@tanstack/react-table";
import type { ReactNode } from "react";

/**
 * Renders a column header. Header functions are called directly rather than
 * mounted as components (what flexRender does): the tables rebuild their
 * columns on every render, so each inline `header: () => …` would be a new
 * component type and React would remount it. Remounting dropped keyboard
 * focus from the sort button after sorting and skipped its arrow turning.
 * Header functions must therefore not call hooks.
 */
export function renderHeader<TData, TValue>(
  header: Header<TData, TValue>,
): ReactNode {
  if (header.isPlaceholder) return null;
  const template = header.column.columnDef.header;
  return typeof template === "function"
    ? template(header.getContext())
    : flexRender(template, header.getContext());
}
