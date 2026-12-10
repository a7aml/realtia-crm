"use client";

import {
  Download,
  FileText,
  FileUp,
  Loader2,
  MessageSquare,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useId, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { cn } from "cn";
import { StatusBadge } from "@/components/status-badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FormError } from "@/features/auth/components/form-error";
import { describeError } from "@/features/auth/error-messages";
import {
  ACCEPTED_FILES,
  DOCUMENT_TYPE_LABELS,
  type DocumentType,
  formatFileSize,
  isAcceptedFile,
  MAX_DOCUMENT_BYTES,
} from "@/features/documents/types";
import { formatDate, formatMoney } from "@/lib/format";
import {
  CONTRACT_STATUS,
  OFFER_STATUS,
  type StatusTone,
} from "@/lib/status-colors";
import type { ClientContract, ClientOffer, PortalAgent } from "../types";

/** Shared by the client and owner portals. */
export const LINK =
  "rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

export const badgeOf = (
  map: Record<string, { label: string; tone: StatusTone }>,
  value: string,
) => map[value] ?? { label: value, tone: "neutral" as const };

export function Heading({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

/** Opens a short-lived signed link in a new tab. */
export async function openLink(get: () => Promise<{ url: string }>) {
  try {
    const link = await get();
    window.open(link.url, "_blank", "noopener,noreferrer");
  } catch (error) {
    toast.error(describeError(error).message);
  }
}

/** A download button that asks for a fresh 5-minute link each time. */
export function DownloadButton({
  label,
  get,
  iconOnly = false,
}: {
  label: string;
  get: () => Promise<{ url: string }>;
  iconOnly?: boolean;
}) {
  const [opening, setOpening] = useState(false);
  const icon = opening ? (
    <Loader2 className="animate-spin" aria-hidden="true" />
  ) : (
    <Download aria-hidden="true" />
  );
  const onClick = async () => {
    setOpening(true);
    await openLink(get);
    setOpening(false);
  };
  return iconOnly ? (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      disabled={opening}
      onClick={onClick}
    >
      {icon}
    </Button>
  ) : (
    <Button variant="outline" disabled={opening} onClick={onClick}>
      {icon}
      {label}
    </Button>
  );
}

export function AgentCard({
  agent,
  label = "Your agent",
  missing,
  messagesHref,
}: {
  agent: PortalAgent | null;
  label?: string;
  missing: string;
  messagesHref?: string;
}) {
  if (!agent) {
    return (
      <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
        {missing}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4">
      <Avatar className="size-12">
        {agent.avatarUrl && <AvatarImage src={agent.avatarUrl} alt="" />}
        <AvatarFallback>
          {agent.name
            .split(" ")
            .map((part) => part[0])
            .join("")
            .slice(0, 2)}
        </AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col text-sm">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="font-medium">{agent.name}</span>
        <a href={`mailto:${agent.email}`} className={`truncate ${LINK}`}>
          {agent.email}
        </a>
        {agent.phone && (
          <a href={`tel:${agent.phone}`} className={LINK}>
            {agent.phone}
          </a>
        )}
      </div>
      {messagesHref && (
        <Button
          variant="outline"
          className="ml-auto"
          render={<Link href={messagesHref} />}
        >
          <MessageSquare aria-hidden="true" />
          Message
        </Button>
      )}
    </div>
  );
}

/** The offer chain, oldest first; `partyOf` says who made each one. */
export function OfferList({
  offers,
  partyOf,
}: {
  offers: ClientOffer[];
  partyOf: (madeBy: ClientOffer["madeBy"]) => string;
}) {
  return (
    <ol className="divide-y rounded-lg border bg-card">
      {offers.map((offer) => {
        const status = badgeOf(OFFER_STATUS, offer.status);
        return (
          <li key={offer.id} className="flex flex-col gap-1 p-4">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium tabular-nums">
                {formatMoney(offer.amount)}
              </span>
              <span className="text-sm text-muted-foreground">
                {partyOf(offer.madeBy)}
              </span>
              <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
            </span>
            <span className="text-xs text-muted-foreground">
              {formatDate(offer.createdAt)}
              {offer.expiresAt &&
                offer.status === "PENDING" &&
                ` · open until ${formatDate(offer.expiresAt)}`}
            </span>
            {offer.conditions && (
              <span className="text-sm whitespace-pre-line">
                {offer.conditions}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Status, dates and price; the signed PDF when there is one. */
export function ContractCard({
  contract,
  download,
}: {
  contract: ClientContract;
  download: () => Promise<{ url: string }>;
}) {
  const status = badgeOf(CONTRACT_STATUS, contract.status);
  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">
          {contract.type === "RENTAL"
            ? "Tenancy agreement"
            : "Sale and purchase"}
        </span>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Price</dt>
          <dd>
            {formatMoney(contract.price)}
            {contract.type === "RENTAL" && " / month"}
          </dd>
        </div>
        {contract.deposit && (
          <div>
            <dt className="text-muted-foreground">Deposit</dt>
            <dd>{formatMoney(contract.deposit)}</dd>
          </div>
        )}
        <div>
          <dt className="text-muted-foreground">Starts</dt>
          <dd>{formatDate(contract.startDate)}</dd>
        </div>
        {contract.endDate && (
          <div>
            <dt className="text-muted-foreground">Ends</dt>
            <dd>{formatDate(contract.endDate)}</dd>
          </div>
        )}
        {contract.signedAt && (
          <div>
            <dt className="text-muted-foreground">Signed</dt>
            <dd>{formatDate(contract.signedAt)}</dd>
          </div>
        )}
      </dl>
      {contract.hasDocument && (
        <div>
          <DownloadButton label="Download signed contract" get={download} />
        </div>
      )}
    </div>
  );
}

interface UploadInput {
  file: File;
  type: DocumentType;
}

/**
 * Drag a file or choose one, pick its type (and anything `extra` adds),
 * then upload. Same file rules as the agent app (documents.md §1).
 */
export function DocumentUploader({
  types,
  upload,
  isPending,
  error,
  reset,
  successText,
  extra,
}: {
  types: readonly DocumentType[];
  upload: (input: UploadInput, done: (fileName: string) => void) => void;
  isPending: boolean;
  error: unknown;
  reset: () => void;
  successText: (fileName: string) => string;
  extra?: ReactNode;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [type, setType] = useState<DocumentType>(types[0] ?? "OTHER");
  const [problem, setProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const items = types.map((value) => ({
    value,
    label: DOCUMENT_TYPE_LABELS[value],
  }));

  const pick = (next: File | undefined) => {
    if (!next) return;
    reset();
    const issue = !isAcceptedFile(next)
      ? "Only PDF, JPG, PNG and WebP files can be uploaded."
      : next.size > MAX_DOCUMENT_BYTES
        ? "The file can be at most 10 MB."
        : null;
    setProblem(issue);
    setFile(issue ? null : next);
  };

  return (
    <div className="flex flex-col gap-3">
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
        {file ? (
          <p className="text-sm break-all">
            {file.name} · {formatFileSize(file.size)}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Drag a file here, or choose one. PDF, JPG, PNG or WebP, up to 10 MB.
          </p>
        )}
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
        <div className="flex flex-wrap items-end justify-center gap-2">
          <Button variant="outline" onClick={() => input.current?.click()}>
            Choose a file
          </Button>
          {file && (
            <>
              {extra}
              <Field className="w-40">
                <FieldLabel htmlFor={`${id}-type`} className="sr-only">
                  Type
                </FieldLabel>
                <Select
                  items={items}
                  value={type}
                  onValueChange={(next) => setType(next as DocumentType)}
                >
                  <SelectTrigger
                    id={`${id}-type`}
                    aria-label="Type"
                    className="w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {items.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Button
                disabled={isPending}
                onClick={() =>
                  upload({ file, type }, (fileName) => {
                    toast.success(successText(fileName));
                    setFile(null);
                  })
                }
              >
                {isPending && (
                  <Loader2 className="animate-spin" aria-hidden="true" />
                )}
                Upload
              </Button>
            </>
          )}
        </div>
      </div>
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      {error ? <FormError error={describeError(error)} /> : null}
    </div>
  );
}

/** One file: its name, a line of details, and a download button. */
export function DocumentLine({
  fileName,
  details,
  download,
}: {
  fileName: string;
  details: (string | null | false)[];
  download: () => Promise<{ url: string }>;
}) {
  return (
    <li className="flex items-start gap-3 p-4">
      <FileText
        className="mt-0.5 size-5 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-sm font-medium break-all">{fileName}</span>
        <span className="text-xs text-muted-foreground">
          {details.filter(Boolean).join(" · ")}
        </span>
      </div>
      <DownloadButton label={`Download ${fileName}`} get={download} iconOnly />
    </li>
  );
}
