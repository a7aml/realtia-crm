"use client";

import { cn } from "cn";
import { MotionListItem } from "@/components/motion/reveal";
import { StatusBadge } from "@/components/status-badge";
import { Checkbox } from "@/components/ui/checkbox";
import { formatTime } from "@/lib/format";
import type { DueTask } from "../types";

interface TaskItemProps {
  task: DueTask;
  isDone: boolean;
  onToggle: (taskId: string, isDone: boolean) => void;
}

/**
 * One task. Only urgent tasks get a colored (danger) badge; every other
 * category stays neutral (design rules: badges must carry meaning).
 */
export function TaskItem({ task, isDone, onToggle }: TaskItemProps) {
  const checkboxId = `task-${task.id}`;
  return (
    <MotionListItem className="border-t first:border-t-0">
      <div className="flex items-start gap-3 py-3">
        <Checkbox
          id={checkboxId}
          checked={isDone}
          onCheckedChange={(checked) => onToggle(task.id, checked === true)}
          className="mt-0.5"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label
            htmlFor={checkboxId}
            className={cn(
              "text-sm",
              isDone && "text-muted-foreground line-through",
            )}
          >
            {task.title}
          </label>
          <span className="text-xs text-muted-foreground tabular-nums">
            {task.dueAt ? `Due ${formatTime(task.dueAt)}` : "No due time"}
            {task.relatedTo && ` · ${task.relatedTo}`}
          </span>
        </div>
        {task.isUrgent ? (
          <StatusBadge tone="danger">Urgent</StatusBadge>
        ) : (
          <StatusBadge tone="neutral">{task.category}</StatusBadge>
        )}
      </div>
    </MotionListItem>
  );
}
