import type { ReactNode } from "react";

/**
 * Body of a record's detail page: the record's own details in the main
 * column, and its related work (viewings, activity, tasks, documents) in a
 * side column. Stacks into one column below the xl breakpoint; with nothing
 * for the side column, the main column takes the full width.
 */
export function DetailColumns({
  children,
  aside,
}: {
  children: ReactNode;
  aside?: ReactNode;
}) {
  if (!aside)
    return <div className="flex min-w-0 flex-col gap-8">{children}</div>;
  return (
    <div className="grid gap-x-12 gap-y-8 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex min-w-0 flex-col gap-8">{children}</div>
      <aside aria-label="Related work" className="flex min-w-0 flex-col gap-8">
        {aside}
      </aside>
    </div>
  );
}
