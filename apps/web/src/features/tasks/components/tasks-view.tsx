"use client";

import { ListChecks, Plus, Search, SearchX } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "@/lib/toast";
import { EmptyState } from "@/components/data-states";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FilterSelect } from "@/features/clients/components/clients-toolbar";
import { RECORD_TYPE_LABELS } from "@/features/documents/types";
import { useDebounced } from "@/hooks/use-debounced";
import { dueLaterToday } from "../due";
import { describeTaskError } from "../error-messages";
import { useCreateTask, useTaskList } from "../hooks/use-tasks";
import {
  PRIORITY_LABELS,
  TASK_GROUPS,
  type TaskFilters,
  type TaskView,
} from "../types";
import { TaskFormSheet } from "./task-form-sheet";
import { TaskList } from "./task-list";

const SEARCH_DELAY_MS = 300;
const INITIAL: TaskFilters = { search: "", priority: "ALL", recordType: "ALL" };

const PRIORITY_ITEMS = [
  { value: "ALL", label: "Any priority" },
  ...Object.entries(PRIORITY_LABELS).map(([value, label]) => ({
    value,
    label,
  })),
];
const RECORD_ITEMS = [
  { value: "ALL", label: "Any record" },
  ...Object.entries(RECORD_TYPE_LABELS).map(([value, label]) => ({
    value,
    label: `${label}s`,
  })),
];

/** One group of the page; hidden while it has no tasks. */
function TaskGroup({
  view,
  title,
  filters,
}: {
  view: TaskView;
  title: string;
  filters: TaskFilters;
}) {
  const headingId = useId();
  const list = useTaskList({ view, filters });
  const total = list.data?.pages[0]?.total;
  if (total === 0) return null;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="text-base font-semibold">
        {title}
        {total !== undefined && (
          <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">
            {total}
          </span>
        )}
      </h2>
      <TaskList list={list} mode="agent" label={title.toLowerCase()} />
    </section>
  );
}

/**
 * Whether every group has answered (with tasks or an error), and whether
 * none has a task. The groups share these queries' cache.
 */
function useGroupsState(filters: TaskFilters): {
  settled: boolean;
  allEmpty: boolean;
} {
  const lists = [
    useTaskList({ view: "overdue", filters }),
    useTaskList({ view: "today", filters }),
    useTaskList({ view: "upcoming", filters }),
    useTaskList({ view: "no-date", filters }),
    useTaskList({ view: "done", filters }),
  ];
  return {
    settled: lists.every((list) => list.data || list.error),
    allEmpty: lists.every((list) => list.data?.pages[0]?.total === 0),
  };
}

/** Type a title, press Enter: a task due later today (§4). */
function QuickAdd() {
  const create = useCreateTask();
  const [title, setTitle] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const value = title.trim();
        if (!value) return;
        create.mutate(
          { title: value, dueAt: dueLaterToday() },
          {
            onSuccess: () => {
              setTitle("");
              toast.success("Task added for today");
            },
            onError: (error) => toast.error(describeTaskError(error).message),
          },
        );
      }}
    >
      <Input
        value={title}
        maxLength={200}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Add a task for today, e.g. Call Mr. Tan about the offer"
        aria-label="Quick add a task for today"
        disabled={create.isPending}
      />
      <Button type="submit" variant="outline" disabled={create.isPending}>
        Add
      </Button>
    </form>
  );
}

/** The agent's tasks, grouped by when they are due (tasks.md §4). */
export function TasksView() {
  const [filters, setFilters] = useState<TaskFilters>(INITIAL);
  const [adding, setAdding] = useState(false);
  const search = useDebounced(filters.search, SEARCH_DELAY_MS);
  const applied = { ...filters, search };
  const { settled, allEmpty } = useGroupsState(applied);
  const hasFilters =
    filters.search.trim() !== "" ||
    filters.priority !== "ALL" ||
    filters.recordType !== "ALL";

  return (
    <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Tasks</h1>
          <p className="text-sm text-muted-foreground">
            Your follow-ups and to-dos, by when they are due.
          </p>
        </div>
        <Button onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" />
          Add task
        </Button>
      </div>
      <QuickAdd />
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={filters.search}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                search: event.target.value,
              }))
            }
            placeholder="Title"
            aria-label="Search tasks by title"
            className="pl-9"
          />
        </div>
        <FilterSelect
          items={PRIORITY_ITEMS}
          value={filters.priority}
          label="Filter by priority"
          className="w-40"
          onChange={(priority) =>
            setFilters((current) => ({
              ...current,
              priority: priority as TaskFilters["priority"],
            }))
          }
        />
        <FilterSelect
          items={RECORD_ITEMS}
          value={filters.recordType}
          label="Filter by linked record"
          className="w-40"
          onChange={(recordType) =>
            setFilters((current) => ({
              ...current,
              recordType: recordType as TaskFilters["recordType"],
            }))
          }
        />
      </div>
      {/* One placeholder until every group has answered, so groups
          don't push each other around as they load one by one. */}
      {!settled ? (
        <TableSkeleton label="Loading tasks" />
      ) : allEmpty ? (
        hasFilters ? (
          <EmptyState
            icon={SearchX}
            title="No tasks match these filters"
            description="Try fewer filters, or clear them all."
            action={
              <Button variant="outline" onClick={() => setFilters(INITIAL)}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={ListChecks}
            title="No tasks yet"
            description="Add follow-ups here, or from a client, owner, property or deal page."
          />
        )
      ) : (
        <div className="flex flex-col gap-8">
          {TASK_GROUPS.map((group) => (
            <TaskGroup key={group.view} {...group} filters={applied} />
          ))}
        </div>
      )}
      <TaskFormSheet open={adding} onOpenChange={setAdding} />
    </div>
  );
}
