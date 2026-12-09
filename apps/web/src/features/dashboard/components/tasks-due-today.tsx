"use client";

import { ListChecks } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { toast } from "@/lib/toast";
import { EmptyState, SectionError } from "@/components/data-states";
import { MotionList, Swap } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { dueLaterToday } from "@/features/tasks/due";
import { describeTaskError } from "@/features/tasks/error-messages";
import {
  useChangeTaskStatus,
  useCreateTask,
} from "@/features/tasks/hooks/use-tasks";
import { useTasksDueToday } from "../hooks/use-dashboard-data";
import { TaskItem } from "./task-item";

const MAX_TITLE_LENGTH = 200;

/**
 * Open tasks due today or overdue (agent-dashboard.md §3). Ticking marks a
 * task done; adding creates a task due later today (tasks.md §4).
 */
export function TasksDueToday() {
  const { data, error, refetch } = useTasksDueToday();
  const move = useChangeTaskStatus();
  const create = useCreateTask();
  const [title, setTitle] = useState("");
  // Ticked here: shown done until the list refreshes without them.
  const [doneById, setDoneById] = useState<Record<string, boolean>>({});
  const tasks = data ?? [];
  const isDone = (id: string) => doneById[id] === true;
  const pending = tasks.filter((task) => !isDone(task.id)).length;

  const toggle = (id: string, done: boolean) => {
    setDoneById((current) => ({ ...current, [id]: done }));
    move.mutate(
      { id, status: done ? "DONE" : "TODO" },
      {
        // The row leaves the list once it refreshes; Undo reopens the task.
        onSuccess: () => {
          if (done) {
            toast.success("Task marked done", {
              action: { label: "Undo", onClick: () => toggle(id, false) },
            });
          }
        },
        onError: (failure) => {
          setDoneById((current) => ({ ...current, [id]: !done }));
          toast.error(describeTaskError(failure).message);
        },
      },
    );
  };

  const add = (event: FormEvent) => {
    event.preventDefault();
    const value = title.trim();
    if (!value) return;
    create.mutate(
      { title: value, dueAt: dueLaterToday() },
      {
        onSuccess: () => setTitle(""),
        onError: (failure) => toast.error(describeTaskError(failure).message),
      },
    );
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>
          Tasks due today
          {data && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              {pending} pending
            </span>
          )}
        </CardTitle>
        <Button
          variant="link"
          className="h-auto p-0"
          render={<Link href="/tasks" />}
        >
          All tasks
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error ? (
          <SectionError error={error} onRetry={() => void refetch()} />
        ) : !data ? (
          <div
            className="flex flex-col gap-3"
            aria-busy="true"
            aria-label="Loading tasks"
          >
            {[0, 1, 2, 3].map((row) => (
              <Skeleton key={row} className="h-10 w-full" />
            ))}
          </div>
        ) : (
          <Swap stateKey={tasks.length === 0 ? "empty" : "list"}>
            {tasks.length === 0 ? (
              <EmptyState icon={ListChecks} title="Nothing due today" />
            ) : (
              <MotionList>
                {tasks.map((task) => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    isDone={isDone(task.id)}
                    onToggle={toggle}
                  />
                ))}
              </MotionList>
            )}
          </Swap>
        )}
        <form className="flex flex-col gap-2" onSubmit={add}>
          <Label htmlFor="new-task">Add a task</Label>
          <Input
            id="new-task"
            value={title}
            placeholder="e.g. Call Mr. Tan about the offer"
            maxLength={MAX_TITLE_LENGTH}
            disabled={create.isPending}
            onChange={(event) => setTitle(event.target.value)}
            aria-describedby="new-task-hint"
          />
          <span id="new-task-hint" className="text-xs text-muted-foreground">
            Press Enter to add it, due later today.
          </span>
        </form>
      </CardContent>
    </Card>
  );
}
