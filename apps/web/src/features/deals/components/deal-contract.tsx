"use client";

import {
  Download,
  FileText,
  FileUp,
  Loader2,
  Pencil,
  Trash2,
} from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { EmptyState } from "@/components/data-states";
import { StatusBadge } from "@/components/status-badge";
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
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/features/auth/components/form-error";
import { formatDate, formatMoney } from "@/lib/format";
import { CONTRACT_STATUS, type ContractStatus } from "@/lib/status-colors";
import { dealsApi } from "../api/deals-api";
import { describeDealError } from "../error-messages";
import { useDealWrite } from "../hooks/use-deals";
import type { DealDetail } from "../types";
import { ContractFormSheet } from "./contract-form-sheet";

const MAX_PDF_BYTES = 10 * 1024 * 1024;

type ContractAction =
  { kind: "status"; to: ContractStatus } | { kind: "delete" };

const STATUS_COPY: Partial<
  Record<
    ContractStatus,
    { button: string; title: string; description: string; done: string }
  >
> = {
  SENT: {
    button: "Mark as sent",
    title: "Mark the contract as sent?",
    description:
      "It can no longer be edited or deleted. Only a lost deal ends it after this.",
    done: "Contract marked as sent",
  },
  SIGNED: {
    button: "Mark as signed",
    title: "Mark the contract as signed?",
    description:
      "This wins the deal: the listing closes, other deals on it are lost and the commission is created.",
    done: "Contract signed: deal won",
  },
  COMPLETED: {
    button: "Mark completed",
    title: "Mark the contract as completed?",
    description: "Everything in it has been done.",
    done: "Contract completed",
  },
  TERMINATED: {
    button: "Terminate",
    title: "Terminate this rental?",
    description: "It ends early. Say why.",
    done: "Contract terminated",
  },
};

const today = () => {
  const date = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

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

function ActionDialog({
  deal,
  action,
  onClose,
}: {
  deal: DealDetail;
  action: ContractAction;
  onClose: () => void;
}) {
  const [signedOn, setSignedOn] = useState(today());
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);
  const write = useDealWrite(() => {
    if (action.kind === "delete") return dealsApi.deleteContract(deal.id);
    return dealsApi.changeContractStatus(deal.id, {
      status: action.to,
      ...(action.to === "SIGNED"
        ? { signedAt: new Date(`${signedOn}T12:00:00`).toISOString() }
        : {}),
      ...(action.to === "TERMINATED"
        ? { terminationReason: reason.trim() }
        : {}),
    });
  });
  const copy =
    action.kind === "delete"
      ? {
          button: "Delete draft",
          title: "Delete the draft contract?",
          description: "Its PDF is deleted too. You can draw up a new one.",
          done: "Draft deleted",
        }
      : STATUS_COPY[action.to];
  if (!copy) return null;
  const destructive =
    action.kind === "delete" ||
    (action.kind === "status" && action.to === "TERMINATED");

  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.title}</AlertDialogTitle>
          <AlertDialogDescription>{copy.description}</AlertDialogDescription>
        </AlertDialogHeader>
        {action.kind === "status" && action.to === "SIGNED" && (
          <Field>
            <FieldLabel htmlFor="signedOn">Signed on</FieldLabel>
            <Input
              id="signedOn"
              type="date"
              max={today()}
              value={signedOn}
              onChange={(event) => setSignedOn(event.target.value)}
            />
          </Field>
        )}
        {action.kind === "status" && action.to === "TERMINATED" && (
          <Field data-invalid={missing}>
            <FieldLabel htmlFor="terminationReason">Reason</FieldLabel>
            <Textarea
              id="terminationReason"
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setMissing(false);
              }}
              aria-invalid={missing}
            />
            <FieldError
              errors={[missing ? { message: "Say why it ends." } : undefined]}
            />
          </Field>
        )}
        {write.error ? (
          <FormError error={describeDealError(write.error)} />
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={write.isPending}
            aria-busy={write.isPending}
            onClick={() => {
              if (
                action.kind === "status" &&
                action.to === "TERMINATED" &&
                !reason.trim()
              ) {
                return setMissing(true);
              }
              write.mutate(undefined, {
                onSuccess: () => {
                  toast.success(copy.done);
                  onClose();
                },
              });
            }}
          >
            {write.isPending && (
              <Loader2 className="animate-spin" aria-hidden="true" />
            )}
            {copy.button}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The signed PDF: upload (deal agent, until signed) and download. */
function ContractPdf({ deal }: { deal: DealDetail }) {
  const input = useRef<HTMLInputElement>(null);
  const [tooBig, setTooBig] = useState(false);
  const [opening, setOpening] = useState(false);
  const upload = useDealWrite((file: File) =>
    dealsApi.uploadContractDocument(deal.id, file),
  );
  const contract = deal.contract;
  if (!contract) return null;

  async function download() {
    setOpening(true);
    try {
      const link = await dealsApi.contractDocumentLink(deal.id);
      window.open(link.url, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(describeDealError(error).message);
    } finally {
      setOpening(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm">
          {contract.document
            ? `${contract.document.fileName} · ${formatDate(contract.document.uploadedAt)}`
            : "No signed PDF yet"}
        </span>
        {contract.canDownload && (
          <Button
            variant="ghost"
            onClick={() => void download()}
            disabled={opening}
          >
            {opening ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Download aria-hidden="true" />
            )}
            Download PDF
          </Button>
        )}
        {contract.canUpload && (
          <>
            <input
              ref={input}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              aria-label="Signed contract PDF"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                if (file.size > MAX_PDF_BYTES) return setTooBig(true);
                setTooBig(false);
                upload.mutate(file, {
                  onSuccess: () => toast.success("PDF uploaded"),
                });
              }}
            />
            <Button
              variant="outline"
              disabled={upload.isPending}
              aria-busy={upload.isPending}
              onClick={() => input.current?.click()}
            >
              {upload.isPending ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <FileUp aria-hidden="true" />
              )}
              {contract.document ? "Replace PDF" : "Upload signed PDF"}
            </Button>
          </>
        )}
      </div>
      {tooBig && (
        <p role="alert" className="text-sm text-destructive">
          The PDF can be at most 10 MB.
        </p>
      )}
      {upload.error ? (
        <FormError error={describeDealError(upload.error)} />
      ) : null}
    </div>
  );
}

/** The contract section of the deal page (contracts.md). */
export function DealContract({ deal }: { deal: DealDetail }) {
  const [editing, setEditing] = useState(false);
  const [action, setAction] = useState<ContractAction | null>(null);
  const contract = deal.contract;
  const isDealAgent = deal.access === "deal-agent";
  const hasAccepted = deal.offers.some((offer) => offer.status === "ACCEPTED");
  const canCreate =
    isDealAgent && !contract && hasAccepted && deal.moves.canLose;

  return (
    <section
      aria-labelledby="contract-heading"
      className="flex max-w-3xl flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="contract-heading" className="text-lg font-semibold">
          Contract
        </h2>
        {contract && (contract.canEdit || contract.nextStatuses.length > 0) && (
          <div className="flex flex-wrap gap-2">
            {contract.canEdit && (
              <>
                <Button
                  variant="ghost"
                  onClick={() => setAction({ kind: "delete" })}
                >
                  <Trash2 aria-hidden="true" />
                  Delete draft
                </Button>
                <Button variant="outline" onClick={() => setEditing(true)}>
                  <Pencil aria-hidden="true" />
                  Edit
                </Button>
              </>
            )}
            {contract.nextStatuses.map((to) => (
              <Button
                key={to}
                variant={to === "TERMINATED" ? "outline" : "default"}
                disabled={to === "SIGNED" && !contract.document}
                title={
                  to === "SIGNED" && !contract.document
                    ? "Upload the signed PDF first"
                    : undefined
                }
                onClick={() => setAction({ kind: "status", to })}
              >
                {STATUS_COPY[to]?.button ?? to}
              </Button>
            ))}
          </div>
        )}
        {canCreate && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            <FileText aria-hidden="true" />
            Draw up contract
          </Button>
        )}
      </div>
      {contract ? (
        <>
          <Rows
            rows={[
              {
                label: "Status",
                value: (
                  <StatusBadge tone={CONTRACT_STATUS[contract.status].tone}>
                    {CONTRACT_STATUS[contract.status].label}
                  </StatusBadge>
                ),
              },
              {
                label: "Type",
                value: contract.type === "SALE" ? "Sale" : "Rental",
              },
              {
                label: contract.type === "RENTAL" ? "Monthly rent" : "Price",
                value: formatMoney(contract.price),
              },
              ...(contract.deposit
                ? [{ label: "Deposit", value: formatMoney(contract.deposit) }]
                : []),
              {
                label: "Term",
                value: contract.endDate
                  ? `${formatDate(contract.startDate)} – ${formatDate(contract.endDate)}`
                  : `From ${formatDate(contract.startDate)}`,
              },
              ...(contract.signedAt
                ? [{ label: "Signed", value: formatDate(contract.signedAt) }]
                : []),
              ...(contract.terminationReason
                ? [
                    {
                      label: "Terminated because",
                      value: contract.terminationReason,
                    },
                  ]
                : []),
              ...(contract.terms
                ? [{ label: "Terms", value: contract.terms }]
                : []),
              { label: "Signed PDF", value: <ContractPdf deal={deal} /> },
            ]}
          />
        </>
      ) : (
        <EmptyState
          icon={FileText}
          title="No contract yet"
          description={
            canCreate
              ? "Draw up the contract from the accepted offer; the deal moves to Contract."
              : "A contract can be drawn up once an offer is accepted."
          }
        />
      )}
      {isDealAgent && (
        <ContractFormSheet
          deal={deal}
          open={editing}
          onOpenChange={setEditing}
        />
      )}
      {action && (
        <ActionDialog
          deal={deal}
          action={action}
          onClose={() => setAction(null)}
        />
      )}
    </section>
  );
}
