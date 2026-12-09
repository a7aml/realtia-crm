"use client";

import { Loader2 } from "lucide-react";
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
import { FormError } from "@/features/auth/components/form-error";
import { formatDayLong, formatTime } from "@/lib/format";
import { toast } from "@/lib/toast";
import { describeViewingError } from "../error-messages";
import { useMoveViewing } from "../hooks/use-viewings";
import { personName, type Viewing } from "../types";

/** A viewing dropped on a new time, waiting for the agent to confirm. */
export interface PendingMove {
  viewing: Viewing;
  to: Date;
}

const when = (date: Date) =>
  `${formatDayLong(date)}, ${formatTime(date.toISOString())}`;

/**
 * The confirm step of drag to reschedule: nothing is saved until the agent
 * confirms. It uses the same reschedule as the detail panel, keeping the
 * viewing's length.
 */
export function RescheduleDialog({
  move,
  onClose,
}: {
  move: PendingMove | null;
  onClose: () => void;
}) {
  const mutation = useMoveViewing();
  const viewing = move?.viewing;

  function confirm() {
    if (!move) return;
    mutation.mutate(
      {
        id: move.viewing.id,
        scheduledAt: move.to.toISOString(),
        durationMinutes: move.viewing.durationMinutes,
      },
      {
        onSuccess: () => {
          toast.success("Viewing rescheduled");
          onClose();
        },
      },
    );
  }

  return (
    <AlertDialog
      open={move !== null}
      onOpenChange={(open) => {
        if (!open) {
          mutation.reset();
          onClose();
        }
      }}
    >
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Move this viewing?</AlertDialogTitle>
          {viewing && move && (
            <AlertDialogDescription>
              {viewing.property.title}
              {viewing.client && ` with ${personName(viewing.client)}`}, from{" "}
              {when(new Date(viewing.scheduledAt))} to {when(move.to)}.
            </AlertDialogDescription>
          )}
        </AlertDialogHeader>
        {mutation.error && (
          <FormError error={describeViewingError(mutation.error)} />
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            disabled={mutation.isPending}
            aria-busy={mutation.isPending}
            onClick={confirm}
          >
            {mutation.isPending && (
              <Loader2 className="animate-spin" aria-hidden="true" />
            )}
            Move viewing
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
