"use client";

import { SectionError } from "@/components/data-states";
import { MotionList } from "@/components/motion/reveal";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { Button } from "@/components/ui/button";
import type { useTaskList } from "../hooks/use-tasks";
import type { TasksMode } from "../types";
import { TaskRow } from "./task-row";

/** The rows of one task list, with "Show more" (20 at a time). */
export function TaskList({
  list,
  mode,
  label,
  showRecord = true,
}: {
  list: ReturnType<typeof useTaskList>;
  mode: TasksMode;
  label: string;
  showRecord?: boolean;
}) {
  if (list.error && !list.data) {
    return (
      <SectionError error={list.error} onRetry={() => void list.refetch()} />
    );
  }
  if (!list.data) return <TableSkeleton label={`Loading ${label}`} />;
  const items = list.data.pages.flatMap((page) => page.items);
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <MotionList className="divide-y rounded-lg border bg-card">
        {items.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            mode={mode}
            showRecord={showRecord}
          />
        ))}
      </MotionList>
      {list.hasNextPage && (
        <div>
          <Button
            variant="outline"
            disabled={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            {list.isFetchingNextPage ? "Loading…" : "Show more"}
          </Button>
        </div>
      )}
    </div>
  );
}
