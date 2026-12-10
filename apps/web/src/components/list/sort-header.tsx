"use client";

import { ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";

export type SortOrder = "asc" | "desc";

export interface TableSort<TColumn extends string> {
  sort: TColumn;
  order: SortOrder;
}

interface SortHeaderProps<TColumn extends string> {
  label: string;
  column: TColumn;
  current: TableSort<TColumn>;
  onSort: (sort: TableSort<TColumn>) => void;
  /** Order on the first click: text sorts A–Z, numbers and dates high first. */
  firstOrder?: SortOrder;
  alignEnd?: boolean;
}

/** A sortable column header: click to sort, click again to flip. */
export function SortHeader<TColumn extends string>({
  label,
  column,
  current,
  onSort,
  firstOrder = "desc",
  alignEnd,
}: SortHeaderProps<TColumn>) {
  const isActive = current.sort === column;
  const nextOrder: SortOrder = !isActive
    ? firstOrder
    : current.order === "asc"
      ? "desc"
      : "asc";
  return (
    <Button
      variant="ghost"
      className={cn("-mx-3 h-10 px-3 font-medium", alignEnd && "ml-auto flex")}
      onClick={() => onSort({ sort: column, order: nextOrder })}
      aria-label={`Sort by ${label.toLowerCase()}`}
    >
      {label}
      {isActive ? (
        // One arrow that turns over when the order flips.
        <ArrowUp
          className={cn(
            "transition-transform duration-(--motion-base) ease-enter motion-reduce:transition-none",
            current.order === "desc" && "rotate-180",
          )}
          aria-hidden="true"
        />
      ) : (
        <ArrowUpDown className="text-muted-foreground" aria-hidden="true" />
      )}
    </Button>
  );
}
