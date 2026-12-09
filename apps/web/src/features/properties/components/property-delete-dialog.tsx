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
import { describePropertyError } from "../error-messages";
import { useDeleteProperty } from "../hooks/use-properties";

interface PropertyDeleteDialogProps {
  property: { id: string; title: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}

/** Confirms deleting a draft and names it (design rules §5). */
export function PropertyDeleteDialog({
  property,
  open,
  onOpenChange,
  onDeleted,
}: PropertyDeleteDialogProps) {
  const remove = useDeleteProperty();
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
          <AlertDialogTitle>Delete “{property.title}”?</AlertDialogTitle>
          <AlertDialogDescription>
            The draft is removed. Only drafts without viewings can be deleted;
            withdraw a published listing instead.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {remove.error && (
          <FormError error={describePropertyError(remove.error)} />
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            aria-busy={remove.isPending}
            onClick={() =>
              remove.mutate(property.id, {
                onSuccess: () => {
                  toast.success("Draft deleted");
                  onOpenChange(false);
                  onDeleted();
                },
              })
            }
          >
            {remove.isPending && (
              <Loader2 className="animate-spin" aria-hidden="true" />
            )}
            Delete draft
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
