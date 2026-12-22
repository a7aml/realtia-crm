"use client";

import { MotionList, MotionListItem } from "@/components/motion/reveal";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Handshake,
  History,
  Pencil,
  RotateCcw,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { DetailColumns } from "@/components/layout/detail-columns";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api-error";
import {
  formatDate,
  formatMoney,
  formatPhone,
  formatRate,
  formatRelativeDateTime,
} from "@/lib/format";
import {
  CLIENT_STATUS,
  COMMISSION_STATUS,
  DEAL_STAGE,
  PROPERTY_STATUS,
  VIEWING_STATUS,
} from "@/lib/status-colors";
import { useDeal } from "../hooks/use-deals";
import {
  DEAL_TYPE_LABELS,
  DEALS_BASE_PATH,
  type DealDetail,
  type DealsMode,
  LOST_REASON_LABELS,
  personName,
  REQUIREMENT_LABELS,
} from "../types";
import { DealValueSheet } from "./deal-form-sheet";
import { DealContract } from "./deal-contract";
import { DealOffers } from "./deal-offers";
import { useForwardMove } from "./deal-move-menu";
import { DealStageDialogs, type StageAction } from "./deal-stage-dialogs";
import { RecordDocuments } from "@/features/documents/components/record-documents";
import { RecordTasks } from "@/features/tasks/components/record-tasks";
import { RecordActivities } from "@/features/activities/components/record-activities";
import { HistoryLink } from "@/features/audit-log/components/history-link";

const LINK_CLASS =
  "rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

function Section({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Rows({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="flex flex-col">
      {rows.map(({ label, value }, index) => (
        <div key={label}>
          {index > 0 && <Separator />}
          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-4">
            <dt className="w-40 shrink-0 text-sm text-muted-foreground">
              {label}
            </dt>
            <dd className="text-sm break-words whitespace-pre-line">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

function BackLink({ mode }: { mode: DealsMode }) {
  return (
    <Button
      variant="ghost"
      className="-ml-3 w-fit"
      render={<Link href={DEALS_BASE_PATH[mode]} />}
    >
      <ArrowLeft aria-hidden="true" />
      All deals
    </Button>
  );
}

/** The deal agent's stage actions; nothing for anyone else (deals.md §1). */
function StageActions({
  deal,
  onAction,
  onEditValue,
}: {
  deal: DealDetail;
  onAction: (action: StageAction) => void;
  onEditValue: () => void;
}) {
  const forward = useForwardMove();
  const { moves } = deal;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {moves.canEdit && (
        <Button variant="outline" onClick={onEditValue}>
          <Pencil aria-hidden="true" />
          Edit value
        </Button>
      )}
      {moves.back && (
        <Button
          variant="outline"
          onClick={() =>
            moves.back && onAction({ kind: "back", deal, to: moves.back })
          }
        >
          <ArrowLeft aria-hidden="true" />
          Back to {DEAL_STAGE[moves.back].label}
        </Button>
      )}
      {moves.canLose && (
        <Button
          variant="outline"
          onClick={() => onAction({ kind: "lose", deal })}
        >
          <XCircle aria-hidden="true" />
          Mark lost
        </Button>
      )}
      {moves.canReopen && (
        <Button onClick={() => onAction({ kind: "reopen", deal })}>
          <RotateCcw aria-hidden="true" />
          Reopen
        </Button>
      )}
      {moves.forward && (
        <Button
          disabled={Boolean(moves.forwardBlockedBy)}
          onClick={() => forward(deal)}
          title={
            moves.forwardBlockedBy
              ? REQUIREMENT_LABELS[moves.forwardBlockedBy]
              : undefined
          }
        >
          Move to {DEAL_STAGE[moves.forward].label}
          <ArrowRight aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}

function summaryRows(deal: DealDetail, mode: DealsMode) {
  const money = (value: DealDetail["expectedValue"]) =>
    value
      ? `${formatMoney(value)}${deal.dealType === "RENT" ? " / month" : ""}`
      : "—";
  return [
    { label: "Type", value: DEAL_TYPE_LABELS[deal.dealType] },
    { label: "Expected value", value: money(deal.expectedValue) },
    ...(deal.finalValue
      ? [{ label: "Final value", value: money(deal.finalValue) }]
      : []),
    ...(mode === "admin" || deal.access === "listing-agent"
      ? [{ label: "Agent", value: personName(deal.agent) }]
      : []),
    { label: "In this stage since", value: formatDate(deal.stageChangedAt) },
    { label: "Created", value: formatDate(deal.createdAt) },
    ...(deal.stage === "LOST"
      ? [
          {
            label: "Lost because",
            value: [
              deal.lostReason ? LOST_REASON_LABELS[deal.lostReason] : "—",
              deal.lostNote,
            ]
              .filter(Boolean)
              .join("\n"),
          },
          {
            label: "Lost at",
            value: deal.lostAtStage ? DEAL_STAGE[deal.lostAtStage].label : "—",
          },
        ]
      : []),
    ...(deal.commission
      ? [
          {
            label: "Commission",
            value: (
              <span className="flex flex-wrap items-center gap-2">
                <span className="tabular-nums">
                  {formatMoney(deal.commission.amount)}
                  {deal.commission.rate &&
                    ` (${formatRate(deal.commission.rate)})`}
                </span>
                <StatusBadge
                  tone={COMMISSION_STATUS[deal.commission.status].tone}
                >
                  {COMMISSION_STATUS[deal.commission.status].label}
                </StatusBadge>
              </span>
            ),
          },
        ]
      : []),
  ];
}

function ClientAndListing({
  deal,
  mode,
}: {
  deal: DealDetail;
  mode: DealsMode;
}) {
  const clientStatus = CLIENT_STATUS[deal.client.status];
  const listingStatus = PROPERTY_STATUS[deal.property.status];
  const base = mode === "admin" ? "/admin" : "";
  // The listing agent may not open another agent's client (404 there).
  const clientName =
    deal.access === "listing-agent" ? (
      personName(deal.client)
    ) : (
      <Link href={`${base}/clients/${deal.client.id}`} className={LINK_CLASS}>
        {personName(deal.client)}
      </Link>
    );
  return (
    <Section id="parties-heading" title="Client and listing">
      <Rows
        rows={[
          {
            label: "Client",
            value: (
              <span className="flex flex-wrap items-center gap-2">
                {clientName}
                <StatusBadge tone={clientStatus.tone}>
                  {clientStatus.label}
                </StatusBadge>
              </span>
            ),
          },
          ...(deal.access === "listing-agent"
            ? []
            : [
                { label: "Email", value: deal.client.email ?? "—" },
                {
                  label: "Phone",
                  value: deal.client.phone
                    ? formatPhone(deal.client.phone)
                    : "—",
                },
              ]),
          {
            label: "Listing",
            value: (
              <span className="flex flex-wrap items-center gap-2">
                <Link
                  href={`${base}/properties/${deal.property.id}`}
                  className={LINK_CLASS}
                >
                  {deal.property.title}
                </Link>
                <StatusBadge tone={listingStatus.tone}>
                  {listingStatus.label}
                </StatusBadge>
              </span>
            ),
          },
          { label: "District", value: deal.property.district ?? "—" },
        ]}
      />
    </Section>
  );
}

function Viewings({ deal }: { deal: DealDetail }) {
  return (
    <Section id="viewings-heading" title="Viewings">
      {deal.viewings.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No viewings yet"
          description="Viewings of this client on this listing appear here."
        />
      ) : (
        <ul className="flex flex-col">
          {deal.viewings.map((viewing, index) => {
            const status = VIEWING_STATUS[viewing.status];
            return (
              <li key={viewing.id}>
                {index > 0 && <Separator />}
                <div className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <span className="w-48 tabular-nums">
                    {formatRelativeDateTime(viewing.scheduledAt)}
                  </span>
                  <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                  {viewing.rating !== null && (
                    <span className="text-muted-foreground">
                      Rated {viewing.rating}/5
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function StageHistory({ deal }: { deal: DealDetail }) {
  return (
    <Section id="history-heading" title="Stage history">
      {deal.history.length === 0 ? (
        <EmptyState icon={History} title="No stage changes yet" />
      ) : (
        <MotionList ordered className="flex flex-col">
          {deal.history.map((entry, index) => (
            <MotionListItem key={entry.id}>
              {index > 0 && <Separator />}
              <div className="flex flex-col gap-1 py-3 text-sm">
                <span>
                  {entry.fromStage
                    ? `${DEAL_STAGE[entry.fromStage].label} → ${DEAL_STAGE[entry.toStage].label}`
                    : `Created at ${DEAL_STAGE[entry.toStage].label}`}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatRelativeDateTime(entry.changedAt)}
                  {entry.changedBy && ` · ${personName(entry.changedBy)}`}
                </span>
                {entry.note && (
                  <span className="text-muted-foreground">{entry.note}</span>
                )}
              </div>
            </MotionListItem>
          ))}
        </MotionList>
      )}
    </Section>
  );
}

/** One deal (deals.md §5). Read only for listing agents and admins. */
export function DealDetailView({ id, mode }: { id: string; mode: DealsMode }) {
  const deal = useDeal(id);
  const [action, setAction] = useState<StageAction | null>(null);
  const [editing, setEditing] = useState(false);

  if (deal.error instanceof ApiError && deal.error.status === 404) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink mode={mode} />
        <EmptyState
          icon={Handshake}
          title="Deal not found"
          description="This deal may belong to another agent."
        />
      </div>
    );
  }
  if (deal.error && !deal.data) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink mode={mode} />
        <SectionError error={deal.error} onRetry={() => void deal.refetch()} />
      </div>
    );
  }
  if (!deal.data) {
    return (
      <div
        className="flex flex-col gap-8"
        aria-busy="true"
        aria-label="Loading deal"
      >
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const data = deal.data;
  const stage = DEAL_STAGE[data.stage];
  const isDealAgent = data.access === "deal-agent";
  return (
    <div className="flex w-full flex-col gap-8">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackLink mode={mode} />
          {mode === "admin" && (
            <HistoryLink
              entityType="Deal"
              entityId={data.id}
              name={data.property.title}
            />
          )}
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold">{data.property.title}</h1>
              <StatusBadge tone={stage.tone}>{stage.label}</StatusBadge>
            </div>
            <p className="text-sm text-muted-foreground">
              {personName(data.client)}
              {data.value && ` · ${formatMoney(data.value)}`}
              {data.access === "listing-agent" &&
                " · On your listing (read only)"}
            </p>
          </div>
          {isDealAgent && (
            <StageActions
              deal={data}
              onAction={setAction}
              onEditValue={() => setEditing(true)}
            />
          )}
        </div>
        {isDealAgent && data.moves.forwardBlockedBy && (
          <p className="text-sm text-muted-foreground">
            Next stage: {REQUIREMENT_LABELS[data.moves.forwardBlockedBy]}.
          </p>
        )}
      </div>
      <DetailColumns
        aside={
          <>
            <RecordTasks
              recordType="DEAL"
              recordId={data.id}
              recordLabel={data.property.title}
              mode={mode}
            />
            <Viewings deal={data} />
            <RecordActivities
              recordType="DEAL"
              recordId={data.id}
              recordLabel={data.property.title}
            />
            <RecordDocuments recordType="DEAL" recordId={data.id} mode={mode} />
          </>
        }
      >
        <Section id="summary-heading" title="Summary">
          <Rows rows={summaryRows(data, mode)} />
        </Section>
        <ClientAndListing deal={data} mode={mode} />
        <DealOffers deal={data} />
        <DealContract deal={data} />
        <StageHistory deal={data} />
      </DetailColumns>
      {isDealAgent && (
        <DealValueSheet deal={data} open={editing} onOpenChange={setEditing} />
      )}
      <DealStageDialogs action={action} onClose={() => setAction(null)} />
    </div>
  );
}
