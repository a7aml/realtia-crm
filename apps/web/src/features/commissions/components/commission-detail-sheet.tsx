"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { toast } from "@/lib/toast";
import { SectionError } from "@/components/data-states";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/features/auth/components/form-error";
import { SubmitButton } from "@/features/auth/components/submit-button";
import {
  formatDate,
  formatMoney,
  formatRate,
  formatRelativeDateTime,
} from "@/lib/format";
import { COMMISSION_STATUS } from "@/lib/status-colors";
import { describeCommissionError, fieldErrors } from "../error-messages";
import {
  useAdjustCommission,
  useCancelCommission,
  useCommission,
} from "../hooks/use-commissions";
import {
  BASIS_LABELS,
  CANCEL_REASON_LABELS,
  type CancelReason,
  type CommissionDetail,
  type CommissionsMode,
  personName,
} from "../types";
import { HistoryLink } from "@/features/audit-log/components/history-link";

const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;
const ACTIONS: Record<string, string> = {
  "commission.created": "Created when the deal was won",
  "commission.approved": "Approved",
  "commission.paid": "Marked as paid",
  "commission.adjusted": "Amount adjusted",
  "commission.cancelled": "Cancelled",
};
const REASONS = Object.entries(CANCEL_REASON_LABELS).map(([value, label]) => ({
  value,
  label,
}));

function Rows({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="flex flex-col">
      {rows.map(({ label, value }, index) => (
        <div key={label}>
          {index > 0 && <Separator />}
          <div className="flex gap-4 py-2.5">
            <dt className="w-32 shrink-0 text-sm text-muted-foreground">
              {label}
            </dt>
            <dd className="text-sm break-words">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

function AdjustForm({
  commission,
  onDone,
}: {
  commission: CommissionDetail;
  onDone: () => void;
}) {
  const [amount, setAmount] = useState(
    String(Number(commission.amount.amount)),
  );
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ amount?: string; reason?: string }>(
    {},
  );
  const adjust = useAdjustCommission(commission.id);
  const api = fieldErrors(adjust.error);
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const value = amount.replace(/,/g, "").trim();
        const next = {
          amount: AMOUNT.test(value)
            ? undefined
            : "Enter an amount of 0 or more.",
          reason: reason.trim() ? undefined : "Say why the amount changes.",
        };
        setErrors(next);
        if (next.amount || next.reason) return;
        adjust.mutate(
          { amount: value, reason: reason.trim() },
          {
            onSuccess: () => {
              toast.success("Amount adjusted");
              onDone();
            },
          },
        );
      }}
    >
      {adjust.error && !api.amount && !api.reason ? (
        <FormError error={describeCommissionError(adjust.error)} />
      ) : null}
      <Field data-invalid={Boolean(errors.amount ?? api.amount)}>
        <FieldLabel htmlFor="adjustAmount">
          New amount ({commission.amount.currency})
        </FieldLabel>
        <Input
          id="adjustAmount"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
        <FieldError
          errors={[
            (errors.amount ?? api.amount)
              ? { message: errors.amount ?? api.amount }
              : undefined,
          ]}
        />
      </Field>
      <Field data-invalid={Boolean(errors.reason ?? api.reason)}>
        <FieldLabel htmlFor="adjustReason">Reason</FieldLabel>
        <Textarea
          id="adjustReason"
          rows={2}
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        <FieldError
          errors={[
            (errors.reason ?? api.reason)
              ? { message: errors.reason ?? api.reason }
              : undefined,
          ]}
        />
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton isPending={adjust.isPending}>Save amount</SubmitButton>
      </div>
    </form>
  );
}

function CancelForm({
  commission,
  onDone,
}: {
  commission: CommissionDetail;
  onDone: () => void;
}) {
  const [reason, setReason] = useState<CancelReason | "">("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{ reason?: string; note?: string }>({});
  const cancel = useCancelCommission(commission.id);
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const next = {
          reason: reason ? undefined : "Choose a reason.",
          note:
            reason === "OTHER" && !note.trim()
              ? "Say why the commission is cancelled."
              : undefined,
        };
        setErrors(next);
        if (next.reason || next.note || !reason) return;
        cancel.mutate(
          { reason, ...(note.trim() ? { note: note.trim() } : {}) },
          {
            onSuccess: () => {
              toast.success("Commission cancelled");
              onDone();
            },
          },
        );
      }}
    >
      <p className="text-sm text-muted-foreground">
        Cancelling {formatMoney(commission.amount)} for{" "}
        {personName(commission.agent)}. This can&apos;t be undone.
      </p>
      {cancel.error ? (
        <FormError error={describeCommissionError(cancel.error)} />
      ) : null}
      <Field data-invalid={Boolean(errors.reason)}>
        <FieldLabel htmlFor="cancelReason">Reason</FieldLabel>
        <Select
          items={REASONS}
          value={reason || null}
          onValueChange={(value) => setReason(String(value) as CancelReason)}
        >
          <SelectTrigger id="cancelReason" className="w-full">
            <SelectValue placeholder="Choose…" />
          </SelectTrigger>
          <SelectContent>
            {REASONS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError
          errors={[errors.reason ? { message: errors.reason } : undefined]}
        />
      </Field>
      <Field data-invalid={Boolean(errors.note)}>
        <FieldLabel htmlFor="cancelNote">
          {reason === "OTHER" ? "Note" : "Note (optional)"}
        </FieldLabel>
        <Textarea
          id="cancelNote"
          rows={2}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <FieldError
          errors={[errors.note ? { message: errors.note } : undefined]}
        />
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          Keep commission
        </Button>
        <Button
          type="submit"
          variant="destructive"
          disabled={cancel.isPending}
          aria-busy={cancel.isPending}
        >
          {cancel.isPending && (
            <Loader2 className="animate-spin" aria-hidden="true" />
          )}
          Cancel commission
        </Button>
      </div>
    </form>
  );
}

function Body({
  commission,
  mode,
}: {
  commission: CommissionDetail;
  mode: CommissionsMode;
}) {
  const [form, setForm] = useState<"adjust" | "cancel" | null>(null);
  const status = COMMISSION_STATUS[commission.status];
  const canCancel = commission.nextStatuses.includes("CANCELLED");
  const dealBase = mode === "admin" ? "/admin/deals" : "/deals";
  return (
    <div className="flex flex-col gap-6 px-4 pb-6">
      {mode === "admin" && (
        <HistoryLink
          entityType="Commission"
          entityId={commission.id}
          name={`Commission on ${commission.deal.propertyTitle}`}
        />
      )}
      <Rows
        rows={[
          {
            label: "Status",
            value: <StatusBadge tone={status.tone}>{status.label}</StatusBadge>,
          },
          { label: "Amount", value: formatMoney(commission.amount) },
          {
            label: "Rate",
            value: commission.rate
              ? `${formatRate(commission.rate)} of the ${
                  commission.basis === "RENTAL" ? "monthly rent" : "sale price"
                }`
              : "—",
          },
          {
            label: "Type",
            value: commission.basis ? BASIS_LABELS[commission.basis] : "—",
          },
          {
            label: "Final value",
            value: commission.deal.finalValue
              ? formatMoney(commission.deal.finalValue)
              : "—",
          },
          {
            label: "Deal",
            value: (
              <Link
                href={`${dealBase}/${commission.deal.id}`}
                className="font-medium underline-offset-4 hover:underline"
              >
                {commission.deal.propertyTitle}
              </Link>
            ),
          },
          { label: "Agent", value: personName(commission.agent) },
          {
            label: "Won",
            value: commission.wonAt ? formatDate(commission.wonAt) : "—",
          },
          ...(commission.paidAt
            ? [
                {
                  label: "Paid",
                  value: `${formatDate(commission.paidAt)} · ${commission.paymentReference ?? ""}`,
                },
              ]
            : []),
          ...(commission.cancelReason
            ? [
                {
                  label: "Cancelled",
                  value: [
                    CANCEL_REASON_LABELS[commission.cancelReason],
                    commission.cancelNote,
                  ]
                    .filter(Boolean)
                    .join(": "),
                },
              ]
            : []),
        ]}
      />
      {(commission.canAdjust || canCancel) && form === null && (
        <div className="flex flex-wrap gap-2">
          {commission.canAdjust && (
            <Button variant="outline" onClick={() => setForm("adjust")}>
              Adjust amount
            </Button>
          )}
          {canCancel && (
            <Button variant="ghost" onClick={() => setForm("cancel")}>
              Cancel commission
            </Button>
          )}
        </div>
      )}
      {form === "adjust" && (
        <AdjustForm commission={commission} onDone={() => setForm(null)} />
      )}
      {form === "cancel" && (
        <CancelForm commission={commission} onDone={() => setForm(null)} />
      )}
      <section
        aria-labelledby="adjustments-heading"
        className="flex flex-col gap-2"
      >
        <h3 id="adjustments-heading" className="text-sm font-semibold">
          Adjustments
        </h3>
        {commission.adjustments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No adjustments.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {commission.adjustments.map((entry) => (
              <li key={entry.id} className="flex flex-col text-sm">
                <span className="tabular-nums">
                  {formatMoney(entry.oldAmount)} →{" "}
                  {formatMoney(entry.newAmount)}
                </span>
                <span className="text-muted-foreground">{entry.reason}</span>
                <span className="text-xs text-muted-foreground">
                  {formatRelativeDateTime(entry.adjustedAt)}
                  {entry.adjustedBy && ` · ${personName(entry.adjustedBy)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section
        aria-labelledby="history-heading"
        className="flex flex-col gap-2"
      >
        <h3 id="history-heading" className="text-sm font-semibold">
          Status history
        </h3>
        <ul className="flex flex-col gap-2">
          {commission.history.map((entry) => (
            <li key={entry.id} className="flex flex-col text-sm">
              <span>{ACTIONS[entry.action] ?? entry.action}</span>
              <span className="text-xs text-muted-foreground">
                {formatRelativeDateTime(entry.at)}
                {entry.by ? ` · ${personName(entry.by)}` : " · System"}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** One commission: deal, rate and basis, history, adjustments (§5). */
export function CommissionDetailSheet({
  id,
  mode,
  onClose,
}: {
  id: string | null;
  mode: CommissionsMode;
  onClose: () => void;
}) {
  const detail = useCommission(id);
  return (
    <Sheet open={id !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Commission</SheetTitle>
          <SheetDescription>
            {detail.data
              ? `${detail.data.deal.propertyTitle} · ${detail.data.deal.clientName}`
              : "Loading…"}
          </SheetDescription>
        </SheetHeader>
        {detail.error ? (
          <div className="px-4">
            <SectionError
              error={detail.error}
              onRetry={() => void detail.refetch()}
            />
          </div>
        ) : detail.data ? (
          <Body key={detail.data.id} commission={detail.data} mode={mode} />
        ) : (
          <div className="flex flex-col gap-3 px-4" aria-busy="true">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-48 w-full" />
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
