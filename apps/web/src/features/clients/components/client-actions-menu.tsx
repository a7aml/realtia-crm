"use client";

import { Ellipsis, Loader2, Pencil, Trash2, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FormError } from "@/features/auth/components/form-error";
import { describeClientError } from "../error-messages";
import { useDeleteClient } from "../hooks/use-clients";
import { CLIENTS_BASE_PATH, clientName } from "../types";

type ClientRef = { id: string; firstName: string; lastName: string };

function DeleteDialog({
  client,
  open,
  onOpenChange,
  onDeleted,
}: {
  client: ClientRef;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
}) {
  const remove = useDeleteClient();
  const name = clientName(client);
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
            {name} is removed from your clients. Clients with viewings or deals
            can&apos;t be deleted; mark them as lost instead.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {remove.error && (
          <FormError error={describeClientError(remove.error)} />
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            aria-busy={remove.isPending}
            onClick={() =>
              remove.mutate(client.id, {
                onSuccess: () => {
                  toast.success(`${name} deleted`);
                  onOpenChange(false);
                  onDeleted?.();
                },
              })
            }
          >
            {remove.isPending && (
              <Loader2 className="animate-spin" aria-hidden="true" />
            )}
            Delete client
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The "…" menu for one of the agent's own clients. */
export function ClientActionsMenu({
  client,
  onEdit,
  showViewLink = false,
  onDeleted,
}: {
  client: ClientRef;
  /** Omitted on the detail page, which has its own Edit button. */
  onEdit?: () => void;
  showViewLink?: boolean;
  onDeleted?: () => void;
}) {
  const [isDeleting, setIsDeleting] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Actions for ${clientName(client)}`}
            />
          }
        >
          <Ellipsis aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          {showViewLink && (
            <DropdownMenuItem
              render={<Link href={`${CLIENTS_BASE_PATH.agent}/${client.id}`} />}
            >
              <UserRound aria-hidden="true" />
              View details
            </DropdownMenuItem>
          )}
          {onEdit && (
            <DropdownMenuItem onClick={onEdit}>
              <Pencil aria-hidden="true" />
              Edit
            </DropdownMenuItem>
          )}
          {(showViewLink || onEdit) && <DropdownMenuSeparator />}
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setIsDeleting(true)}
          >
            <Trash2 aria-hidden="true" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DeleteDialog
        client={client}
        open={isDeleting}
        onOpenChange={setIsDeleting}
        onDeleted={onDeleted}
      />
    </>
  );
}
