"use client";

import {
  ArrowLeft,
  Download,
  FileText,
  FileUp,
  Handshake,
  Loader2,
  MessageSquare,
} from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { EmptyState, SectionError } from "@/components/data-states";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { FormError } from "@/features/auth/components/form-error";
import { describeError } from "@/features/auth/error-messages";
import {
  DOCUMENT_TYPE_LABELS,
  formatFileSize,
  isAcceptedFile,
  MAX_DOCUMENT_BYTES,
  ACCEPTED_FILES,
} from "@/features/documents/types";
import { formatDate, formatMoney } from "@/lib/format";
import {
  CONTRACT_STATUS,
  DEAL_STAGE,
  OFFER_STATUS,
  type StatusTone,
} from "@/lib/status-colors";
import { ApiError } from "@/lib/api-error";
import {
  clientDocumentLink,
  contractDocumentLink,
  useClientDeal,
  useClientDeals,
  useClientDocuments,
  useUploadClientDocument,
} from "../api";
import {
  CLIENT_UPLOAD_TYPES,
  type ClientDocument,
  type ClientUploadType,
  PORTAL_PATHS,
} from "../types";

const LINK =
  "rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

/** The stages a client sees as progress (lost deals show their badge). */
const PROGRESS = ["NEW", "VIEWING", "OFFER", "NEGOTIATION", "CONTRACT", "WON"];

const badgeOf = (
  map: Record<string, { label: string; tone: StatusTone }>,
  value: string,
) => map[value] ?? { label: value, tone: "neutral" as const };

/** Opens a short-lived signed link in a new tab. */
async function openLink(get: () => Promise<{ url: string }>) {
  try {
    const link = await get();
    window.open(link.url, "_blank", "noopener,noreferrer");
  } catch (error) {
    toast.error(describeError(error).message);
  }
}

/** /portal/deals: the client's deals (client-portal.md §2). */
export function ClientDealsView() {
  const deals = useClientDeals();
  let body: React.ReactNode;
  if (deals.error && !deals.data) {
    body = (
      <SectionError error={deals.error} onRetry={() => void deals.refetch()} />
    );
  } else if (!deals.data) {
    body = <Skeleton className="h-48 w-full" aria-label="Loading deals" />;
  } else if (deals.data.length === 0) {
    body = (
      <EmptyState
        icon={Handshake}
        title="No deals yet"
        description="When you make an offer on a home with your agent, it shows here."
      />
    );
  } else {
    body = (
      <ul className="divide-y rounded-lg border bg-card">
        {deals.data.map((deal) => {
          const stage = badgeOf(DEAL_STAGE, deal.stage);
          return (
            <li
              key={deal.id}
              className="flex items-center justify-between gap-3 p-4"
            >
              <span className="flex min-w-0 flex-col">
                <Link
                  href={`${PORTAL_PATHS.deals}/${deal.id}`}
                  className={`truncate text-sm font-medium ${LINK}`}
                >
                  {deal.propertyTitle}
                </Link>
                <span className="text-xs text-muted-foreground">
                  {deal.dealType === "RENT" ? "Rental" : "Purchase"}
                  {deal.propertyDistrict && ` · ${deal.propertyDistrict}`} ·
                  Updated {formatDate(deal.updatedAt)}
                </span>
              </span>
              <StatusBadge tone={stage.tone}>{stage.label}</StatusBadge>
            </li>
          );
        })}
      </ul>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Your deals</h1>
        <p className="text-sm text-muted-foreground">
          Offers and contracts on the homes you are buying or renting.
        </p>
      </div>
      {body}
    </div>
  );
}

/** /portal/deals/:id: read only (offers stay with the agent, offers.md). */
export function ClientDealView({ id }: { id: string }) {
  const deal = useClientDeal(id);
  const [opening, setOpening] = useState(false);

  if (deal.error) {
    return deal.error instanceof ApiError && deal.error.status === 404 ? (
      <EmptyState
        icon={Handshake}
        title="Deal not found"
        description="It may have been closed."
      />
    ) : (
      <SectionError error={deal.error} onRetry={() => void deal.refetch()} />
    );
  }
  if (!deal.data)
    return <Skeleton className="h-96 w-full" aria-label="Loading deal" />;
  const data = deal.data;
  const stage = badgeOf(DEAL_STAGE, data.stage);
  const reached = PROGRESS.indexOf(data.stage);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <Button
          variant="ghost"
          className="-ml-3 w-fit"
          render={<Link href={PORTAL_PATHS.deals} />}
        >
          <ArrowLeft aria-hidden="true" />
          All deals
        </Button>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{data.propertyTitle}</h1>
          <StatusBadge tone={stage.tone}>{stage.label}</StatusBadge>
        </div>
        <p className="text-sm text-muted-foreground">
          {data.dealType === "RENT" ? "Rental" : "Purchase"} · listed at{" "}
          {formatMoney(data.listingPrice)} · with {data.agentName} ·{" "}
          <Link href={`/listings/${data.propertyId}`} className={LINK}>
            See the listing
          </Link>
        </p>
      </div>
      {reached >= 0 && (
        <ol className="grid grid-cols-6 gap-1" aria-label="Progress">
          {PROGRESS.map((step, index) => (
            <li key={step} className="flex flex-col gap-1">
              <span
                className={cn(
                  "h-1.5 rounded-full",
                  index <= reached ? "bg-primary" : "bg-muted",
                )}
              />
              <span
                className={cn(
                  "truncate text-xs",
                  index === reached ? "font-medium" : "text-muted-foreground",
                )}
                aria-current={index === reached ? "step" : undefined}
              >
                {badgeOf(DEAL_STAGE, step).label}
              </span>
            </li>
          ))}
        </ol>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Offers</h2>
        {data.offers.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No offers yet. Ask your agent to make one for you.
          </p>
        ) : (
          <ol className="divide-y rounded-lg border bg-card">
            {data.offers.map((offer) => {
              const status = badgeOf(OFFER_STATUS, offer.status);
              return (
                <li key={offer.id} className="flex flex-col gap-1 p-4">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium tabular-nums">
                      {formatMoney(offer.amount)}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {offer.madeBy === "CLIENT"
                        ? "your offer"
                        : "from the owner"}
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
        )}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Contract</h2>
        {data.contract ? (
          <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">
                {data.contract.type === "RENTAL"
                  ? "Tenancy agreement"
                  : "Sale and purchase"}
              </span>
              <StatusBadge
                tone={badgeOf(CONTRACT_STATUS, data.contract.status).tone}
              >
                {badgeOf(CONTRACT_STATUS, data.contract.status).label}
              </StatusBadge>
            </div>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted-foreground">Price</dt>
                <dd>
                  {formatMoney(data.contract.price)}
                  {data.contract.type === "RENTAL" && " / month"}
                </dd>
              </div>
              {data.contract.deposit && (
                <div>
                  <dt className="text-muted-foreground">Deposit</dt>
                  <dd>{formatMoney(data.contract.deposit)}</dd>
                </div>
              )}
              <div>
                <dt className="text-muted-foreground">Starts</dt>
                <dd>{formatDate(data.contract.startDate)}</dd>
              </div>
              {data.contract.endDate && (
                <div>
                  <dt className="text-muted-foreground">Ends</dt>
                  <dd>{formatDate(data.contract.endDate)}</dd>
                </div>
              )}
              {data.contract.signedAt && (
                <div>
                  <dt className="text-muted-foreground">Signed</dt>
                  <dd>{formatDate(data.contract.signedAt)}</dd>
                </div>
              )}
            </dl>
            {data.contract.hasDocument && (
              <div>
                <Button
                  variant="outline"
                  disabled={opening}
                  onClick={async () => {
                    setOpening(true);
                    await openLink(() => contractDocumentLink(data.id));
                    setOpening(false);
                  }}
                >
                  {opening ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Download aria-hidden="true" />
                  )}
                  Download signed contract
                </Button>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            There is no contract yet. Your agent prepares it once an offer is
            accepted.
          </p>
        )}
      </section>
      <div>
        <Button
          variant="outline"
          render={<Link href={PORTAL_PATHS.messages} />}
        >
          <MessageSquare aria-hidden="true" />
          Message your agent
        </Button>
      </div>
    </div>
  );
}

function Uploader() {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadClientDocument();
  const [file, setFile] = useState<File | null>(null);
  const [type, setType] = useState<ClientUploadType>("IDENTITY");
  const [problem, setProblem] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const items = CLIENT_UPLOAD_TYPES.map((value) => ({
    value,
    label: DOCUMENT_TYPE_LABELS[value],
  }));

  const pick = (next: File | undefined) => {
    if (!next) return;
    upload.reset();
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
          <p className="text-sm">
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
              <Field className="w-40">
                <FieldLabel htmlFor={`${id}-type`} className="sr-only">
                  Type
                </FieldLabel>
                <Select
                  items={items}
                  value={type}
                  onValueChange={(next) => setType(next as ClientUploadType)}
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
                disabled={upload.isPending}
                onClick={() =>
                  upload.mutate(
                    { file, type },
                    {
                      onSuccess: (doc) => {
                        toast.success(
                          `${doc.fileName} uploaded. Your agent can see it.`,
                        );
                        setFile(null);
                      },
                    },
                  )
                }
              >
                {upload.isPending && (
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
      {upload.error ? <FormError error={describeError(upload.error)} /> : null}
    </div>
  );
}

function DocumentRow({ doc }: { doc: ClientDocument }) {
  const [opening, setOpening] = useState(false);
  return (
    <li className="flex items-start gap-3 p-4">
      <FileText
        className="mt-0.5 size-5 shrink-0 text-muted-foreground"
        aria-hidden="true"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-sm font-medium break-all">{doc.fileName}</span>
        <span className="text-xs text-muted-foreground">
          {[
            doc.contractFile
              ? "Signed contract"
              : DOCUMENT_TYPE_LABELS[doc.type],
            doc.about,
            formatFileSize(doc.sizeBytes),
            doc.byYou ? "Uploaded by you" : `From ${doc.uploadedBy}`,
            formatDate(doc.createdAt),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Download ${doc.fileName}`}
        disabled={opening}
        onClick={async () => {
          setOpening(true);
          await openLink(() => clientDocumentLink(doc.id));
          setOpening(false);
        }}
      >
        {opening ? (
          <Loader2 className="animate-spin" aria-hidden="true" />
        ) : (
          <Download aria-hidden="true" />
        )}
      </Button>
    </li>
  );
}

/** /portal/documents: their own files and signed contracts (§2–3). */
export function ClientDocumentsView() {
  const documents = useClientDocuments();
  let body: React.ReactNode;
  if (documents.error && !documents.data) {
    body = (
      <SectionError
        error={documents.error}
        onRetry={() => void documents.refetch()}
      />
    );
  } else if (!documents.data) {
    body = <Skeleton className="h-48 w-full" aria-label="Loading documents" />;
  } else if (documents.data.length === 0) {
    body = (
      <EmptyState
        icon={FileText}
        title="No documents yet"
        description="Upload your ID or payslips for your agent; signed contracts appear here too."
      />
    );
  } else {
    body = (
      <ul className="divide-y rounded-lg border bg-card">
        {documents.data.map((doc) => (
          <DocumentRow key={doc.id} doc={doc} />
        ))}
      </ul>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Your documents</h1>
        <p className="text-sm text-muted-foreground">
          Files you shared with your agent, and your signed contracts. Download
          links work for 5 minutes.
        </p>
      </div>
      <Uploader />
      {body}
    </div>
  );
}
