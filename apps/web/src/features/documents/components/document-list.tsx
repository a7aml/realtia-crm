"use client";

import { FileImage, FileText, Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import {
  DOCUMENT_TYPE_LABELS,
  type DocumentsMode,
  formatFileSize,
  RECORD_TYPE_LABELS,
  type RecordDocument,
  recordHref,
} from "../types";
import { DocumentActions, useDownloadDocument } from "./document-actions";

const LINK_CLASS =
  "rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

/**
 * Documents as rows (name, type, size, uploaded by, date), wrapping on
 * small screens. On the documents pages each row also names its record.
 */
export function DocumentList({
  items,
  mode,
  showRecord = false,
}: {
  items: RecordDocument[];
  mode: DocumentsMode;
  showRecord?: boolean;
}) {
  const { download, opening } = useDownloadDocument();
  return (
    <ul className="divide-y rounded-lg border bg-card">
      {items.map((doc) => {
        const Icon = doc.format === "pdf" ? FileText : FileImage;
        const isDeleted = doc.deletedAt !== null;
        const facts = [
          DOCUMENT_TYPE_LABELS[doc.type],
          formatFileSize(doc.sizeBytes),
          `Uploaded by ${doc.uploadedBy.name}`,
          formatDate(doc.createdAt),
        ];
        return (
          <li key={doc.id} className="flex items-start gap-3 p-4">
            <Icon
              className="mt-0.5 size-5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                {isDeleted ? (
                  <span className="text-sm font-medium break-all">
                    {doc.fileName}
                  </span>
                ) : (
                  <button
                    type="button"
                    className={`text-left text-sm font-medium break-all ${LINK_CLASS}`}
                    onClick={() => void download(doc)}
                    aria-label={`Download ${doc.fileName}`}
                  >
                    {doc.fileName}
                  </button>
                )}
                {opening === doc.id && (
                  <Loader2
                    className="size-4 animate-spin text-muted-foreground"
                    aria-label="Opening"
                  />
                )}
                {doc.sensitive && (
                  <Badge variant="outline">
                    <Lock aria-hidden="true" />
                    Sensitive
                  </Badge>
                )}
                {doc.contractFile && (
                  <Badge variant="secondary">Signed contract</Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                {facts.join(" · ")}
              </p>
              {showRecord && doc.record && (
                <p className="text-sm text-muted-foreground">
                  {RECORD_TYPE_LABELS[doc.record.type]}:{" "}
                  <Link
                    href={recordHref(mode, doc.record)}
                    className={`text-foreground ${LINK_CLASS}`}
                  >
                    {doc.record.label}
                  </Link>
                  {mode === "admin" &&
                    doc.agent &&
                    ` · Agent: ${doc.agent.name}`}
                </p>
              )}
              {isDeleted && doc.deletedAt && (
                <p className="text-sm text-muted-foreground">
                  Deleted {formatDate(doc.deletedAt)}
                  {doc.canRestore ? "" : " · can no longer be restored"}
                </p>
              )}
            </div>
            <DocumentActions
              doc={doc}
              isAdmin={mode === "admin"}
              onDownload={(item) => void download(item)}
            />
          </li>
        );
      })}
    </ul>
  );
}
