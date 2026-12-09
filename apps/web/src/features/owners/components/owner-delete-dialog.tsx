"use client";

import { Loader2 } from "lucide-react";
import { toast } from "@/lib/toast";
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
import { describeOwnerError } from "../error-messages";
import { useDeleteOwner } from "../hooks/use-owners";
import { ownerName } from "../types";

interface OwnerDeleteDialogProps {
  owner: { id: string; firstName: string; lastName: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
}

/** Confirms deleting an owner and names who is deleted (design rules §5). */
export function OwnerDeleteDialog({
  owner,
  open,
  onOpenChange,
  onDeleted,
}: OwnerDeleteDialogProps) {
  const remove = useDeleteOwner();
  const name = ownerName(owner);

  function confirm() {
    remove.mutate(owner.id, {
      onSuccess: () => {
        toast.success(`${name} deleted`);
        onOpenChange(false);
        onDeleted?.();
      },
    });
  }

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
          <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            {name} is removed from your owners. Owners who still have properties
            can&apos;t be deleted.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {remove.error && <FormError error={describeOwnerError(remove.error)} />}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            aria-busy={remove.isPending}
            onClick={confirm}
          >
            {remove.isPending && (
              <Loader2 className="animate-spin" aria-hidden="true" />
            )}
            Delete owner
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
