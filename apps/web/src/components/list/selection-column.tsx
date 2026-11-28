"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Checkbox } from "@/components/ui/checkbox";

/** Rows picked for a bulk action, kept across pages by the list view. */
export interface RowSelection {
  selected: Set<string>;
  onSelect: (ids: string[], checked: boolean) => void;
  /** Names a row for screen readers ("Select Cara Lim"). */
  labelOf: (id: string) => string;
}

/**
 * A first column of checkboxes. Clicks on it never open the row (the row
 * click handler ignores them, and they stop here too).
 */
export function selectionColumn<TRow extends { id: string }>(
  selection: RowSelection,
): ColumnDef<TRow> {
  return {
    id: "select",
    header: ({ table }) => {
      const ids = table.getRowModel().rows.map((row) => row.original.id);
      const count = ids.filter((id) => selection.selected.has(id)).length;
      return (
        <Checkbox
          aria-label="Select every row on this page"
          checked={count > 0 && count === ids.length}
          indeterminate={count > 0 && count < ids.length}
          onCheckedChange={(checked) => selection.onSelect(ids, checked)}
        />
      );
    },
    cell: ({ row }) => (
      <span onClick={(event) => event.stopPropagation()}>
        <Checkbox
          aria-label={`Select ${selection.labelOf(row.original.id)}`}
          checked={selection.selected.has(row.original.id)}
          onCheckedChange={(checked) =>
            selection.onSelect([row.original.id], checked)
          }
        />
      </span>
    ),
  };
}

/** Adds or removes ids from a selection set (immutably). */
export function toggleSelection(
  current: Set<string>,
  ids: string[],
  checked: boolean,
): Set<string> {
  const next = new Set(current);
  for (const id of ids) {
    if (checked) next.add(id);
    else next.delete(id);
  }
  return next;
}
