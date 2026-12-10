"use client";

import { Loader2 } from "lucide-react";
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
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { FormError } from "@/features/auth/components/form-error";
import { describeCommissionError } from "../error-messages";
import {
  useApproveCommissions,
  usePayCommissions,
} from "../hooks/use-commissions";

type Action = "approve" | "pay" | null;

const todayInSingapore = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Singapore" }).format(
    new Date(),
  );

const count = (n: number) => `${n} commission${n === 1 ? "" : "s"}`;

/**
 * Bulk Approve / Mark as paid for the selected commissions (commissions.md
 * §4). All-or-nothing: if one cannot move, nothing changes.
 */
export function BulkActions({
  ids,
  onDone,
}: {
  ids: string[];
  onDone: () => void;
}) {
  const [action, setAction] = useState<Action>(null);
  const [paidAt, setPaidAt] = useState(todayInSingapore());
  const [reference, setReference] = useState("");
  const [missing, setMissing] = useState(false);
  const approve = useApproveCommissions();
  const pay = usePayCommissions();
  const mutation = action === "pay" ? pay : approve;

  const open = (next: Action) => {
    approve.reset();
    pay.reset();
    setMissing(false);
    setReference("");
    setPaidAt(todayInSingapore());
    setAction(next);
  };
  const finish = (message: string) => () => {
    toast.success(message);
    setAction(null);
    onDone();
  };

  return (
    <div
      role="region"
      aria-label="Selected commissions"
      className="flex flex-wrap items-center gap-3 rounded-lg bg-muted px-4 py-2"
    >
      <span className="text-sm font-medium">{count(ids.length)} selected</span>
      <Button variant="outline" onClick={() => open("approve")}>
        Approve
      </Button>
      <Button variant="outline" onClick={() => open("pay")}>
        Mark as paid
      </Button>
      <Button variant="ghost" onClick={onDone}>
        Clear selection
      </Button>
      <AlertDialog
        open={action !== null}
        onOpenChange={(next) => !next && setAction(null)}
      >
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {action === "pay"
                ? `Mark ${count(ids.length)} as paid?`
                : `Approve ${count(ids.length)}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {action === "pay"
                ? "Only approved commissions can be paid. They all get this date and reference. Paid is final."
                : "Only pending commissions can be approved. If one cannot, nothing changes."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {action === "pay" && (
            <div className="flex flex-col gap-4">
              <Field>
                <FieldLabel htmlFor="paidAt">Paid on</FieldLabel>
                <Input
                  id="paidAt"
                  type="date"
                  max={todayInSingapore()}
                  value={paidAt}
                  onChange={(event) => setPaidAt(event.target.value)}
                />
              </Field>
              <Field data-invalid={missing}>
                <FieldLabel htmlFor="paymentReference">
                  Payment reference
                </FieldLabel>
                <Input
                  id="paymentReference"
                  maxLength={100}
                  placeholder="e.g. PAY-2026-11-014"
                  value={reference}
                  aria-invalid={missing}
                  onChange={(event) => {
                    setReference(event.target.value);
                    setMissing(false);
                  }}
                />
                <FieldError
                  errors={[
                    missing
                      ? { message: "Enter the payment reference." }
                      : undefined,
                  ]}
                />
              </Field>
            </div>
          )}
          {mutation.error ? (
            <FormError error={describeCommissionError(mutation.error)} />
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              disabled={mutation.isPending}
              aria-busy={mutation.isPending}
              onClick={() => {
                if (action === "approve") {
                  approve.mutate(ids, {
                    onSuccess: finish(`${count(ids.length)} approved`),
                  });
                  return;
                }
                if (!reference.trim()) return setMissing(true);
                pay.mutate(
                  { ids, paidAt, paymentReference: reference.trim() },
                  { onSuccess: finish(`${count(ids.length)} marked as paid`) },
                );
              }}
            >
              {mutation.isPending && (
                <Loader2 className="animate-spin" aria-hidden="true" />
              )}
              {action === "pay" ? "Mark as paid" : "Approve"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
