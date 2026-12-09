"use client";

import { FileUp, Files, Loader2, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { cn } from "cn";
import { EmptyState, SectionError } from "@/components/data-states";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { FormError } from "@/features/auth/components/form-error";
import { describeDocumentError } from "../error-messages";
import { useDocumentList, useUploadDocument } from "../hooks/use-documents";
import {
  ACCEPTED_FILES,
  type DocumentsMode,
  type DocumentType,
  formatFileSize,
  isAcceptedFile,
  MAX_DOCUMENT_BYTES,
  type RecordType,
} from "../types";
import { DocumentList } from "./document-list";
import { TypeSelect } from "./type-select";

/** documents.md §1: at most 50 per record, so one page shows them all. */
const PAGE_SIZE = 50;

function fileProblem(file: File): string | null {
  if (!isAcceptedFile(file)) {
    return "Only PDF, JPG, PNG and WebP files can be uploaded.";
  }
  if (file.size > MAX_DOCUMENT_BYTES) return "The file can be at most 10 MB.";
  return null;
}

/** Drag and drop or choose a file, then pick its type (§3). */
function Uploader({
  recordType,
  recordId,
}: {
  recordType: RecordType;
  recordId: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [type, setType] = useState<DocumentType | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [typeMissing, setTypeMissing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const upload = useUploadDocument();

  function pick(next: File | undefined) {
    if (!next) return;
    upload.reset();
    const issue = fileProblem(next);
    setProblem(issue);
    setFile(issue ? null : next);
    setType(null);
    setTypeMissing(false);
  }

  function reset() {
    setFile(null);
    setType(null);
    setTypeMissing(false);
    upload.reset();
  }

  if (file) {
    return (
      <form
        className="flex flex-col gap-4 rounded-lg border bg-card p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!type) return setTypeMissing(true);
          upload.mutate(
            { file, type, recordType, recordId },
            {
              onSuccess: (doc) => {
                toast.success(`${doc.fileName} uploaded`);
                reset();
              },
            },
          );
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col">
            <span className="text-sm font-medium break-all">{file.name}</span>
            <span className="text-sm text-muted-foreground">
              {formatFileSize(file.size)}
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Choose another file"
            disabled={upload.isPending}
            onClick={reset}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
        <Field data-invalid={typeMissing || undefined} className="sm:max-w-xs">
          <FieldLabel htmlFor={`${id}-type`}>Type</FieldLabel>
          <TypeSelect
            id={`${id}-type`}
            value={type}
            invalid={typeMissing}
            onChange={(next) => {
              setType(next);
              setTypeMissing(false);
            }}
          />
          {typeMissing && <FieldError>Choose a type.</FieldError>}
        </Field>
        {upload.error ? (
          <FormError error={describeDocumentError(upload.error)} />
        ) : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={upload.isPending}>
            {upload.isPending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <FileUp aria-hidden="true" />
            )}
            Upload
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={upload.isPending}
            onClick={reset}
          >
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        className={cn(
          "flex flex-col items-center gap-2 rounded-lg border border-dashed p-6 text-center",
          dragging && "border-primary bg-primary/5",
        )}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          pick(event.dataTransfer.files[0]);
        }}
      >
        <FileUp className="size-5 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Drag a file here, or</p>
        <input
          ref={input}
          type="file"
          accept={ACCEPTED_FILES}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            pick(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <Button variant="outline" onClick={() => input.current?.click()}>
          Choose a file
        </Button>
        <p className="text-xs text-muted-foreground">
          PDF, JPG, PNG or WebP, up to 10 MB.
        </p>
      </div>
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}

/** The Documents section of a client, owner, property or deal page (§3). */
export function RecordDocuments({
  recordType,
  recordId,
  mode,
}: {
  recordType: RecordType;
  recordId: string;
  mode: DocumentsMode;
}) {
  const headingId = useId();
  const list = useDocumentList({
    page: 1,
    pageSize: PAGE_SIZE,
    record: { type: recordType, id: recordId },
  });

  let body: React.ReactNode;
  if (list.error && !list.data) {
    body = (
      <SectionError error={list.error} onRetry={() => void list.refetch()} />
    );
  } else if (!list.data) {
    body = <TableSkeleton label="Loading documents" />;
  } else if (list.data.items.length === 0) {
    body = (
      <EmptyState
        icon={Files}
        title="No documents yet"
        description={
          list.data.canUpload
            ? "Upload IDs, floor plans, title deeds and other files for this record."
            : "Documents added to this record appear here."
        }
      />
    );
  } else {
    body = <DocumentList items={list.data.items} mode={mode} />;
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex max-w-3xl flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={headingId} className="text-lg font-semibold">
          Documents
        </h2>
        {list.data?.canUpload && (
          <span className="text-sm text-muted-foreground tabular-nums">
            {list.data.total} of 50
          </span>
        )}
      </div>
      {list.data?.canUpload && list.data.total < PAGE_SIZE && (
        <Uploader recordType={recordType} recordId={recordId} />
      )}
      <div aria-live="polite" aria-busy={list.isFetching}>
        {body}
      </div>
    </section>
  );
}
