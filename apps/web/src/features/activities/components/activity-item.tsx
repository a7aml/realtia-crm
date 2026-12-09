"use client";

import { MotionListItem } from "@/components/motion/reveal";
import { Ellipsis, Loader2, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "@/lib/toast";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/features/auth/components/form-error";
import { formatDue } from "@/features/tasks/due";
import { describeActivityError } from "../error-messages";
import { useDeleteActivity } from "../hooks/use-activities";
import { ACTIVITY_ICONS, ACTIVITY_LABELS, type Activity } from "../types";
import { ActivityFormSheet } from "./activity-form-sheet";

const MIN_REASON = 3;

function DeleteDialog({
  activity,
  open,
  onOpenChange,
}: {
  activity: Activity;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const remove = useDeleteActivity();
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);
  const label = ACTIVITY_LABELS[activity.type].toLowerCase();

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          remove.reset();
          setReason("");
          setMissing(false);
        }
        onOpenChange(next);
      }}
    >
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this {label}?</AlertDialogTitle>
          <AlertDialogDescription>
            It is removed from the record for good. The audit log keeps that it
            was deleted, and by whom.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {activity.needsReason && (
          <Field data-invalid={missing || undefined}>
            <FieldLabel htmlFor={`reason-${activity.id}`}>Reason</FieldLabel>
            <Textarea
              id={`reason-${activity.id}`}
              rows={3}
              maxLength={500}
              value={reason}
              aria-invalid={missing}
              placeholder="e.g. Logged on the wrong client"
              onChange={(event) => {
                setReason(event.target.value);
                setMissing(false);
              }}
            />
            {missing && (
              <FieldError>Say why, in at least 3 characters.</FieldError>
            )}
          </Field>
        )}
        {remove.error ? (
          <FormError error={describeActivityError(remove.error)} />
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => {
              const text = reason.trim();
              if (activity.needsReason && text.length < MIN_REASON) {
                return setMissing(true);
              }
              remove.mutate(
                {
                  id: activity.id,
                  reason: activity.needsReason ? text : undefined,
                },
                {
                  onSuccess: () => {
                    toast.success("Activity deleted");
                    onOpenChange(false);
                  },
                },
              );
            }}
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

/** One entry of a record's activity timeline. */
export function ActivityItem({ activity }: { activity: Activity }) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const Icon = ACTIVITY_ICONS[activity.type];
  const hasActions = activity.canEdit || activity.canDelete;

  return (
    <MotionListItem>
      <div className="flex gap-3 p-4">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-muted">
          <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium">
              {activity.subject ?? ACTIVITY_LABELS[activity.type]}
            </span>
            {activity.fromClient && (
              <StatusBadge tone="neutral">On the client</StatusBadge>
            )}
          </div>
          {activity.body && (
            <p className="text-sm break-words whitespace-pre-line">
              {activity.body}
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {activity.subject && `${ACTIVITY_LABELS[activity.type]} · `}
            <time dateTime={activity.occurredAt}>
              {formatDue(activity.occurredAt)}
            </time>{" "}
            · {activity.loggedBy.name}
          </p>
        </div>
        {hasActions && (
          <>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Actions for this ${ACTIVITY_LABELS[activity.type].toLowerCase()}`}
                  />
                }
              >
                <Ellipsis aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                {activity.canEdit && (
                  <DropdownMenuItem onClick={() => setEditing(true)}>
                    <Pencil aria-hidden="true" />
                    Edit
                  </DropdownMenuItem>
                )}
                {activity.canDelete && (
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setDeleting(true)}
                  >
                    <Trash2 aria-hidden="true" />
                    {activity.needsReason ? "Delete…" : "Delete"}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            {activity.canEdit && (
              <ActivityFormSheet
                open={editing}
                onOpenChange={setEditing}
                activity={activity}
              />
            )}
            {activity.canDelete && (
              <DeleteDialog
                activity={activity}
                open={deleting}
                onOpenChange={setDeleting}
              />
            )}
          </>
        )}
      </div>
    </MotionListItem>
  );
}
