"use client";

import { MotionListItem } from "@/components/motion/reveal";
import { Ellipsis, Loader2, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { cn } from "cn";
import { StatusBadge } from "@/components/status-badge";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FormError } from "@/features/auth/components/form-error";
import { RECORD_TYPE_LABELS, recordHref } from "@/features/documents/types";
import { formatDate } from "@/lib/format";
import { formatDue } from "../due";
import { describeTaskError } from "../error-messages";
import { useChangeTaskStatus, useDeleteTask } from "../hooks/use-tasks";
import {
  isOpen,
  MOVE_LABELS,
  PRIORITY_LABELS,
  type Task,
  type TaskStatus,
  type TasksMode,
} from "../types";
import { TaskFormSheet } from "./task-form-sheet";

const LINK_CLASS =
  "rounded-sm text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

function DeleteDialog({
  task,
  open,
  onOpenChange,
}: {
  task: Task;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const remove = useDeleteTask();
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) remove.reset();
        onOpenChange(next);
      }}
    >
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete “{task.title}”?</AlertDialogTitle>
          <AlertDialogDescription>
            The task is removed for good. To keep it as history, cancel it
            instead.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {remove.error ? (
          <FormError error={describeTaskError(remove.error)} />
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(task.id, {
                onSuccess: () => {
                  toast.success("Task deleted");
                  onOpenChange(false);
                },
              })
            }
          >
            {remove.isPending && (
              <Loader2 className="animate-spin" aria-hidden="true" />
            )}
            Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** One task: tick it done, see when and what it is about, act on it. */
export function TaskRow({
  task,
  mode,
  showRecord = true,
}: {
  task: Task;
  mode: TasksMode;
  showRecord?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const move = useChangeTaskStatus();
  const isClosed = !isOpen(task.status);
  const checkboxId = `task-${task.id}`;
  const canTick =
    task.canEdit && task.status !== "CANCELLED" && !move.isPending;

  // A promise rather than mutate()'s callbacks: a ticked task usually leaves
  // the list when it refreshes, and callbacks of an unmounted row never run,
  // so the toast (and its Undo) would be lost.
  const moveTo = (status: TaskStatus) =>
    move.mutateAsync({ id: task.id, status }).then(
      (saved) => {
        // Undo reopens it, the same as unticking (no new endpoint).
        if (saved.status === "DONE") {
          toast.success(`Done: ${saved.title}`, {
            action: { label: "Undo", onClick: () => void moveTo("TODO") },
          });
        }
      },
      (error: unknown) => {
        toast.error(describeTaskError(error).message);
      },
    );

  const facts: React.ReactNode[] = [];
  if (task.dueAt) {
    facts.push(
      <span
        key="due"
        className={cn(task.isOverdue && "font-medium text-destructive")}
      >
        {task.isOverdue ? "Overdue · " : "Due "}
        {formatDue(task.dueAt)}
      </span>,
    );
  }
  if (task.status === "DONE" && task.completedAt) {
    facts.push(<span key="done">Done {formatDate(task.completedAt)}</span>);
  }
  if (showRecord && task.record) {
    const label = `${RECORD_TYPE_LABELS[task.record.type]}: ${task.record.label}`;
    facts.push(
      task.record.canOpen ? (
        <Link
          key="record"
          href={recordHref(mode, task.record)}
          className={LINK_CLASS}
        >
          {label}
        </Link>
      ) : (
        <span key="record">{label}</span>
      ),
    );
  }
  if (mode === "admin") {
    facts.push(<span key="who">For {task.assignedTo.name}</span>);
  }
  const moves = task.nextStatuses.filter(
    (status) =>
      !(status === "DONE" || (status === "TODO" && task.status === "DONE")),
  );

  return (
    <MotionListItem>
      <div className="flex items-start gap-3 p-4">
        <Checkbox
          id={checkboxId}
          checked={task.status === "DONE"}
          disabled={!canTick}
          aria-label={
            task.status === "DONE"
              ? `Reopen ${task.title}`
              : `Mark ${task.title} done`
          }
          onCheckedChange={(checked) => void moveTo(checked ? "DONE" : "TODO")}
          className="mt-0.5"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor={checkboxId}
              className={cn(
                "text-sm font-medium break-words",
                isClosed && "text-muted-foreground line-through",
              )}
            >
              {task.title}
            </label>
            {task.priority === "HIGH" && !isClosed && (
              <StatusBadge tone="danger">{PRIORITY_LABELS.HIGH}</StatusBadge>
            )}
            {task.status === "IN_PROGRESS" && (
              <StatusBadge tone="info">In progress</StatusBadge>
            )}
            {task.status === "CANCELLED" && (
              <StatusBadge tone="neutral">Cancelled</StatusBadge>
            )}
          </div>
          {task.description && (
            <p className="text-sm whitespace-pre-line text-muted-foreground">
              {task.description}
            </p>
          )}
          {facts.length > 0 && (
            <p className="flex flex-wrap gap-x-1 text-sm text-muted-foreground">
              {facts.map((fact, index) => (
                <span key={index} className="flex gap-x-1">
                  {index > 0 && <span aria-hidden="true">·</span>}
                  {fact}
                </span>
              ))}
            </p>
          )}
        </div>
        {task.canEdit && (
          <>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Actions for ${task.title}`}
                  />
                }
              >
                <Ellipsis aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={() => setEditing(true)}>
                  <Pencil aria-hidden="true" />
                  Edit
                </DropdownMenuItem>
                {moves.map((status) => (
                  <DropdownMenuItem
                    key={status}
                    onClick={() => void moveTo(status)}
                  >
                    {task.status === "CANCELLED" && status === "TODO"
                      ? "Reopen"
                      : MOVE_LABELS[status]}
                  </DropdownMenuItem>
                ))}
                {task.canDelete && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setDeleting(true)}
                    >
                      <Trash2 aria-hidden="true" />
                      Delete
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <TaskFormSheet
              open={editing}
              onOpenChange={setEditing}
              task={task}
            />
            <DeleteDialog
              task={task}
              open={deleting}
              onOpenChange={setDeleting}
            />
          </>
        )}
      </div>
    </MotionListItem>
  );
}
