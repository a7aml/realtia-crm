"use client";

import { Ellipsis, Pencil, Trash2, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { OWNERS_BASE_PATH, ownerName } from "../types";
import { OwnerDeleteDialog } from "./owner-delete-dialog";

interface OwnerActionsMenuProps {
  owner: { id: string; firstName: string; lastName: string };
  /** Omitted on the detail page, which has its own Edit button. */
  onEdit?: () => void;
  showViewLink?: boolean;
  onDeleted?: () => void;
}

/** The "…" menu for one of the agent's own owners. */
export function OwnerActionsMenu({
  owner,
  onEdit,
  showViewLink = false,
  onDeleted,
}: OwnerActionsMenuProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Actions for ${ownerName(owner)}`}
            />
          }
        >
          <Ellipsis aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          {showViewLink && (
            <DropdownMenuItem
              render={<Link href={`${OWNERS_BASE_PATH.agent}/${owner.id}`} />}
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
      <OwnerDeleteDialog
        owner={owner}
        open={isDeleting}
        onOpenChange={setIsDeleting}
        onDeleted={onDeleted}
      />
    </>
  );
}
