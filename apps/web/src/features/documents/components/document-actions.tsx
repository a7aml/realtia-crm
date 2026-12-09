"use client";

import {
  Download,
  Ellipsis,
  Loader2,
  Pencil,
  RotateCcw,
  Trash2,
} from "lucide-react";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { FormError } from "@/features/auth/components/form-error";
import { documentsApi } from "../api/documents-api";
import { describeDocumentError } from "../error-messages";
import {
  useDeleteDocument,
  useRestoreDocument,
  useUpdateDocument,
} from "../hooks/use-documents";
import type { DocumentType, RecordDocument } from "../types";
import { TypeSelect } from "./type-select";

/** Opens a 5-minute signed link (documents.md §1). */
export function useDownloadDocument() {
  const [opening, setOpening] = useState<string | null>(null);
  async function download(doc: RecordDocument) {
    setOpening(doc.id);
    try {
      const link = await documentsApi.downloadLink(doc.id);
      window.open(link.url, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(describeDocumentError(error).message);
    } finally {
      setOpening(null);
    }
  }
  return { download, opening };
}

/** The name without its extension, which stays as it is (§2). */
const baseName = (fileName: string) =>
  fileName.includes(".")
    ? fileName.slice(0, fileName.lastIndexOf("."))
    : fileName;

function EditDialog({
  doc,
  open,
  onOpenChange,
}: {
  doc: RecordDocument;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const update = useUpdateDocument();
  const [name, setName] = useState(baseName(doc.fileName));
  const [type, setType] = useState<DocumentType>(doc.type);
  const [missing, setMissing] = useState(false);
  const extension = doc.fileName.slice(baseName(doc.fileName).length);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setName(baseName(doc.fileName));
          setType(doc.type);
          setMissing(false);
          update.reset();
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit document</DialogTitle>
          <DialogDescription>
            Change its name or type. The file itself stays the same.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return setMissing(true);
            update.mutate(
              { id: doc.id, fileName: name.trim(), type },
              {
                onSuccess: () => {
                  toast.success("Document updated");
                  onOpenChange(false);
                },
              },
            );
          }}
        >
          <Field data-invalid={missing || undefined}>
            <FieldLabel htmlFor={`doc-name-${doc.id}`}>Name</FieldLabel>
            <div className="flex items-center gap-2">
              <Input
                id={`doc-name-${doc.id}`}
                value={name}
                maxLength={110}
                aria-invalid={missing}
                onChange={(event) => {
                  setName(event.target.value);
                  setMissing(false);
                }}
              />
              <span className="text-sm text-muted-foreground">{extension}</span>
            </div>
            {missing && <FieldError>Enter a name.</FieldError>}
          </Field>
          <Field>
            <FieldLabel htmlFor={`doc-type-${doc.id}`}>Type</FieldLabel>
            <TypeSelect
              id={`doc-type-${doc.id}`}
              value={type}
              onChange={setType}
            />
          </Field>
          {update.error ? (
            <FormError error={describeDocumentError(update.error)} />
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={update.isPending}>
              {update.isPending && (
                <Loader2 className="animate-spin" aria-hidden="true" />
              )}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({
  doc,
  open,
  onOpenChange,
  isAdmin,
}: {
  doc: RecordDocument;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAdmin: boolean;
}) {
  const remove = useDeleteDocument();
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
          <AlertDialogTitle>Delete {doc.fileName}?</AlertDialogTitle>
          <AlertDialogDescription>
            {isAdmin
              ? "It disappears at once. You can restore it from Documents within 30 days; after that the file is removed for good."
              : "It disappears at once. An admin can restore it within 30 days; after that the file is removed for good."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {remove.error ? (
          <FormError error={describeDocumentError(remove.error)} />
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(doc.id, {
                onSuccess: () => {
                  toast.success(`${doc.fileName} deleted`);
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

/** The "…" menu of one document: download, edit, delete, restore. */
export function DocumentActions({
  doc,
  isAdmin,
  onDownload,
}: {
  doc: RecordDocument;
  isAdmin: boolean;
  onDownload: (doc: RecordDocument) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const restore = useRestoreDocument();
  const isDeleted = doc.deletedAt !== null;
  if (isDeleted && !doc.canRestore) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Actions for ${doc.fileName}`}
            />
          }
        >
          <Ellipsis aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          {isDeleted ? (
            <DropdownMenuItem
              disabled={restore.isPending}
              onClick={() =>
                restore.mutate(doc.id, {
                  onSuccess: () => toast.success(`${doc.fileName} restored`),
                  onError: (error) =>
                    toast.error(describeDocumentError(error).message),
                })
              }
            >
              <RotateCcw aria-hidden="true" />
              Restore
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => onDownload(doc)}>
              <Download aria-hidden="true" />
              Download
            </DropdownMenuItem>
          )}
          {!isDeleted && doc.canEdit && (
            <>
              <DropdownMenuItem onClick={() => setEditing(true)}>
                <Pencil aria-hidden="true" />
                Edit
              </DropdownMenuItem>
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
      {doc.canEdit && (
        <>
          <EditDialog doc={doc} open={editing} onOpenChange={setEditing} />
          <DeleteDialog
            doc={doc}
            open={deleting}
            onOpenChange={setDeleting}
            isAdmin={isAdmin}
          />
        </>
      )}
    </>
  );
}
