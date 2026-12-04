"use client";

import { ArrowLeft, FileText, Handshake, MessageSquare } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { EmptyState, SectionError } from "@/components/data-states";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DOCUMENT_TYPE_LABELS,
  formatFileSize,
} from "@/features/documents/types";
import { formatDate, formatMoney } from "@/lib/format";
import { DEAL_STAGE } from "@/lib/status-colors";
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
  type ClientUploadType,
  PORTAL_PATHS,
} from "../types";
import {
  badgeOf,
  ContractCard,
  DocumentLine,
  DocumentUploader,
  LINK,
  OfferList,
} from "./portal-parts";

/** The stages a client sees as progress (lost deals show their badge). */
export const PROGRESS = [
  "NEW",
  "VIEWING",
  "OFFER",
  "NEGOTIATION",
  "CONTRACT",
  "WON",
];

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
          <OfferList
            offers={data.offers}
            partyOf={(madeBy) =>
              madeBy === "CLIENT" ? "your offer" : "from the owner"
            }
          />
        )}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Contract</h2>
        {data.contract ? (
          <ContractCard
            contract={data.contract}
            download={() => contractDocumentLink(data.id)}
          />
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
  const upload = useUploadClientDocument();
  return (
    <DocumentUploader
      types={CLIENT_UPLOAD_TYPES}
      upload={(input, done) =>
        upload.mutate(
          { file: input.file, type: input.type as ClientUploadType },
          { onSuccess: (doc) => done(doc.fileName) },
        )
      }
      isPending={upload.isPending}
      error={upload.error}
      reset={upload.reset}
      successText={(fileName) => `${fileName} uploaded. Your agent can see it.`}
    />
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
          <DocumentLine
            key={doc.id}
            fileName={doc.fileName}
            details={[
              doc.contractFile
                ? "Signed contract"
                : DOCUMENT_TYPE_LABELS[doc.type],
              doc.about,
              formatFileSize(doc.sizeBytes),
              doc.byYou ? "Uploaded by you" : `From ${doc.uploadedBy}`,
              formatDate(doc.createdAt),
            ]}
            download={() => clientDocumentLink(doc.id)}
          />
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
