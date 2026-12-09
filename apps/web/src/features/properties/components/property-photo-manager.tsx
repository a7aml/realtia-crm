"use client";

import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  ImagePlus,
  Star,
  Trash2,
} from "lucide-react";
import Image from "next/image";
import { type DragEvent, type HTMLAttributes, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { cn } from "cn";
import { IconButton } from "@/components/icon-button";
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
import { ACCEPTED_PHOTO_TYPES } from "../api/upload-photo";
import { describePropertyError } from "../error-messages";
import { usePhotoUpload } from "../hooks/use-photo-upload";
import {
  useRemovePhoto,
  useReorderPhotos,
  useSetCover,
} from "../hooks/use-properties";
import type { PropertyDetail, PropertyPhoto } from "../types";

const MAX_PHOTOS = 20;

/** `ids` with the photo at `from` moved to `to`. */
function moved(ids: string[], from: number, to: number): string[] {
  const next = [...ids];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}

function PhotoRow({
  photo,
  index,
  count,
  disabled,
  onMove,
  onCover,
  onRemove,
  dragProps,
}: {
  photo: PropertyPhoto;
  index: number;
  count: number;
  disabled: boolean;
  onMove: (to: number) => void;
  onCover: () => void;
  onRemove: () => void;
  dragProps: HTMLAttributes<HTMLLIElement> & { draggable: boolean };
}) {
  return (
    <li
      {...dragProps}
      className="flex items-center gap-3 rounded-lg border bg-card p-2"
    >
      <GripVertical
        className="size-4 shrink-0 cursor-grab text-muted-foreground"
        aria-hidden="true"
      />
      <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-sm bg-muted">
        <Image
          src={photo.urls.thumbnail}
          alt={`Photo ${index + 1}`}
          fill
          unoptimized
          sizes="80px"
          className="object-cover"
        />
      </div>
      <span className="flex-1 text-sm">
        Photo {index + 1}
        {photo.isCover && (
          <span className="ml-2 text-xs text-muted-foreground">Cover</span>
        )}
      </span>
      <IconButton
        icon={ArrowUp}
        label="Move up"
        disabled={disabled || index === 0}
        onClick={() => onMove(index - 1)}
      />
      <IconButton
        icon={ArrowDown}
        label="Move down"
        disabled={disabled || index === count - 1}
        onClick={() => onMove(index + 1)}
      />
      <IconButton
        icon={Star}
        label="Make cover photo"
        disabled={disabled || photo.isCover}
        onClick={onCover}
      />
      <IconButton
        icon={Trash2}
        label="Delete photo"
        disabled={disabled}
        onClick={onRemove}
      />
    </li>
  );
}

/**
 * Photos of the agent's own listing: upload (straight to storage), reorder
 * by drag and drop or with the arrow buttons, set the cover, delete.
 */
export function PropertyPhotoManager({
  property,
}: {
  property: PropertyDetail;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [toDelete, setToDelete] = useState<number | null>(null);
  const upload = usePhotoUpload(property.id);
  const reorder = useReorderPhotos(property.id);
  const setCover = useSetCover(property.id);
  const remove = useRemovePhoto(property.id);
  const photos = property.photos;
  const ids = photos.map((photo) => photo.id);
  const isBusy =
    upload.isUploading ||
    reorder.isPending ||
    setCover.isPending ||
    remove.isPending;
  const error = reorder.error ?? setCover.error ?? remove.error;
  const room = MAX_PHOTOS - photos.length;

  const move = (from: number, to: number) => {
    if (from !== to) reorder.mutate(moved(ids, from, to));
  };
  const dragProps = (index: number) => ({
    draggable: !isBusy,
    onDragStart: () => setDragFrom(index),
    onDragOver: (event: DragEvent) => event.preventDefault(),
    onDrop: () => {
      if (dragFrom !== null) move(dragFrom, index);
      setDragFrom(null);
    },
  });

  async function onFiles(files: FileList | null) {
    const chosen = Array.from(files ?? []).slice(0, room);
    if (input.current) input.current.value = "";
    if (chosen.length === 0) return;
    const problems = await upload.upload(chosen);
    const added = chosen.length - problems.length;
    if (added > 0)
      toast.success(`${added} ${added === 1 ? "photo" : "photos"} added`);
  }

  return (
    <section
      aria-labelledby="photos-heading"
      className="flex max-w-3xl flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="photos-heading" className="text-lg font-semibold">
            Photos
          </h2>
          <p className="text-sm text-muted-foreground">
            JPG, PNG or WebP, up to 10 MB each, {MAX_PHOTOS} at most. The cover
            shows first.
          </p>
        </div>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPTED_PHOTO_TYPES.join(",")}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => void onFiles(event.target.files)}
        />
        <Button
          variant="outline"
          disabled={isBusy || room <= 0}
          onClick={() => input.current?.click()}
        >
          <ImagePlus aria-hidden="true" />
          {upload.progress
            ? `Uploading ${upload.progress.done + 1} of ${upload.progress.total}`
            : "Add photos"}
        </Button>
      </div>
      {upload.problems.length > 0 && (
        <div
          role="alert"
          className="flex flex-col gap-1 text-sm text-destructive"
        >
          {upload.problems.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </div>
      )}
      {error && <FormError error={describePropertyError(error)} />}
      {photos.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No photos yet. A listing needs at least one before it can be
          published.
        </p>
      ) : (
        <ol className={cn("flex flex-col gap-2", isBusy && "opacity-60")}>
          {photos.map((photo, index) => (
            <PhotoRow
              key={photo.id}
              photo={photo}
              index={index}
              count={photos.length}
              disabled={isBusy}
              onMove={(to) => move(index, to)}
              onCover={() => setCover.mutate(photo.id)}
              onRemove={() => setToDelete(index)}
              dragProps={dragProps(index)}
            />
          ))}
        </ol>
      )}
      <AlertDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
      >
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete photo {(toDelete ?? 0) + 1}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The photo is removed from this listing for good. If it is the
              cover, the next photo becomes the cover.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={() => {
                const photo = toDelete === null ? undefined : photos[toDelete];
                if (photo) remove.mutate(photo.id);
                setToDelete(null);
              }}
            >
              Delete photo
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
