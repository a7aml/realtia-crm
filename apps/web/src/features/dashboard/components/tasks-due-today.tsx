"use client";

import { ListChecks } from "lucide-react";
import { type KeyboardEvent, useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useTasksDueToday } from "../hooks/use-dashboard-data";
import type { DueTask } from "../types";
import { TaskItem } from "./task-item";

const END_OF_DAY_HOUR = 18;
const MAX_TITLE_LENGTH = 200;

function newLocalTask(title: string): DueTask {
  const dueAt = new Date();
  dueAt.setHours(END_OF_DAY_HOUR, 0, 0, 0);
  return {
    id: crypto.randomUUID(),
    title,
    dueAt: dueAt.toISOString(),
    relatedTo: "",
    category: "Task",
    isUrgent: false,
    isDone: false,
  };
}

/** Tasks for today. Checking and adding are local until the tasks API exists. */
export function TasksDueToday() {
  const { data, error, refetch } = useTasksDueToday();
  const [addedTasks, setAddedTasks] = useState<DueTask[]>([]);
  const [doneById, setDoneById] = useState<Record<string, boolean>>({});
  const tasks = [...(data ?? []), ...addedTasks];
  const isDone = (task: DueTask) => doneById[task.id] ?? task.isDone;
  const pending = tasks.filter((task) => !isDone(task)).length;

  const addTask = (event: KeyboardEvent<HTMLInputElement>) => {
    const title = event.currentTarget.value.trim();
    if (event.key !== "Enter" || !title) return;
    setAddedTasks((current) => [...current, newLocalTask(title)]);
    event.currentTarget.value = "";
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Tasks due today
          {data && (
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              {pending} pending
            </span>
          )}
        </CardTitle>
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
        ) : tasks.length === 0 ? (
          <EmptyState icon={ListChecks} title="Nothing due today" />
        ) : (
          <ul>
            {tasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                isDone={isDone(task)}
                onToggle={(id, done) =>
                  setDoneById((current) => ({ ...current, [id]: done }))
                }
              />
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-2">
          <Label htmlFor="new-task">Add a task</Label>
          <Input
            id="new-task"
            placeholder="e.g. Call Mr. Tan about the offer"
            maxLength={MAX_TITLE_LENGTH}
            onKeyDown={addTask}
            aria-describedby="new-task-hint"
          />
          <span id="new-task-hint" className="text-xs text-muted-foreground">
            Press Enter to add. Saved on this page only for now.
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
