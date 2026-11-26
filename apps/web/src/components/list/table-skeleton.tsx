import { Skeleton } from "@/components/ui/skeleton";

/** Loading state shaped like a table: one bar per row. */
export function TableSkeleton({ label }: { label: string }) {
  return (
    <div
      className="flex flex-col gap-2 rounded-lg border bg-card p-4"
      aria-busy="true"
      aria-label={label}
    >
      {Array.from({ length: 6 }, (_, row) => (
        <Skeleton key={row} className="h-10 w-full" />
      ))}
    </div>
  );
}
