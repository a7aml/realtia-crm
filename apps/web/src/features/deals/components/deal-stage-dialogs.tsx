"use client";

import { Loader2 } from "lucide-react";
import { type ReactNode, useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/features/auth/components/form-error";
import { DEAL_STAGE, type DealStage } from "@/lib/status-colors";
import { describeDealError } from "../error-messages";
import { useLoseDeal, useMoveDeal, useReopenDeal } from "../hooks/use-deals";
import { type DealCard, LOST_REASON_LABELS, type LostReason } from "../types";

/** A stage change that needs the agent's confirmation first. */
export type StageAction =
  | { kind: "back"; deal: DealCard; to: DealStage }
  | { kind: "lose"; deal: DealCard }
  | { kind: "reopen"; deal: DealCard };

const NOTE_MAX = 500;
const LOST_REASONS = Object.entries(LOST_REASON_LABELS)
  // Set by the system when another deal on the listing is won.
  .filter(([value]) => value !== "PROPERTY_UNAVAILABLE")
  .map(([value, label]) => ({ value, label }));

function title(deal: DealCard) {
  return deal.property.title;
}

function Dialog({
  open,
  onClose,
  heading,
  description,
  children,
  error,
  confirm,
}: {
  open: boolean;
  onClose: () => void;
  heading: string;
  description: string;
  children?: ReactNode;
  error: unknown;
  confirm: ReactNode;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{heading}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        {error ? <FormError error={describeDealError(error)} /> : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          {confirm}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ConfirmButton({
  label,
  isPending,
  destructive = false,
  onClick,
}: {
  label: string;
  isPending: boolean;
  destructive?: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant={destructive ? "destructive" : "default"}
      disabled={isPending}
      aria-busy={isPending}
      onClick={onClick}
    >
      {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
      {label}
    </Button>
  );
}

function NoteField({
  id,
  label,
  value,
  onChange,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea
        id={id}
        rows={3}
        maxLength={NOTE_MAX}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
      />
      <FieldError errors={[error ? { message: error } : undefined]} />
    </Field>
  );
}

/** deals.md §3: one step back needs a note; the accepted offer is withdrawn. */
function BackDialog({
  action,
  onClose,
}: {
  action: Extract<StageAction, { kind: "back" }>;
  onClose: () => void;
}) {
  const [note, setNote] = useState("");
  const [missing, setMissing] = useState(false);
  const move = useMoveDeal();
  const label = DEAL_STAGE[action.to].label;
  return (
    <Dialog
      open
      onClose={onClose}
      heading={`Move back to ${label}?`}
      description={`${title(action.deal)}. An accepted offer is withdrawn${
        action.deal.stage === "CONTRACT"
          ? " and the draft contract deleted"
          : ""
      }.`}
      error={move.error}
      confirm={
        <ConfirmButton
          label={`Move back to ${label}`}
          isPending={move.isPending}
          onClick={() => {
            if (!note.trim()) return setMissing(true);
            move.mutate(
              {
                deal: action.deal,
                request: { kind: "back", to: action.to, note: note.trim() },
              },
              {
                onSuccess: () => {
                  toast.success(`Deal moved back to ${label}`);
                  onClose();
                },
              },
            );
          }}
        />
      }
    >
      <NoteField
        id="back-note"
        label="Why does it go back?"
        value={note}
        onChange={(value) => {
          setNote(value);
          setMissing(false);
        }}
        error={missing ? "Add a note." : undefined}
      />
    </Dialog>
  );
}

/** deals.md §3: a reason is required; OTHER needs a note. */
function LoseDialog({
  deal,
  onClose,
}: {
  deal: DealCard;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<LostReason | "">("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{ reason?: string; note?: string }>({});
  const lose = useLoseDeal();
  return (
    <Dialog
      open
      onClose={onClose}
      heading="Mark this deal as lost?"
      description={`${title(deal)} with ${deal.client.firstName} ${deal.client.lastName}. You can reopen it while the listing is available.`}
      error={lose.error}
      confirm={
        <ConfirmButton
          label="Mark lost"
          destructive
          isPending={lose.isPending}
          onClick={() => {
            const next = {
              reason: reason ? undefined : "Choose a reason.",
              note:
                reason === "OTHER" && !note.trim()
                  ? "Say why the deal was lost."
                  : undefined,
            };
            setErrors(next);
            if (next.reason || next.note || !reason) return;
            lose.mutate(
              { deal, reason, note },
              {
                onSuccess: () => {
                  toast.success("Deal marked lost");
                  onClose();
                },
              },
            );
          }}
        />
      }
    >
      <Field data-invalid={Boolean(errors.reason)}>
        <FieldLabel htmlFor="lost-reason">Reason</FieldLabel>
        <Select
          items={LOST_REASONS}
          value={reason || null}
          onValueChange={(value) => setReason(String(value) as LostReason)}
        >
          <SelectTrigger
            id="lost-reason"
            className="w-full"
            aria-invalid={Boolean(errors.reason)}
          >
            <SelectValue placeholder="Choose…" />
          </SelectTrigger>
          <SelectContent>
            {LOST_REASONS.map((item) => (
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
      <NoteField
        id="lost-note"
        label={reason === "OTHER" ? "Note" : "Note (optional)"}
        value={note}
        onChange={setNote}
        error={errors.note}
      />
    </Dialog>
  );
}

function ReopenDialog({
  deal,
  onClose,
}: {
  deal: DealCard;
  onClose: () => void;
}) {
  const reopen = useReopenDeal();
  return (
    <Dialog
      open
      onClose={onClose}
      heading="Reopen this deal?"
      description={`${title(deal)}. It goes back to the stage it was lost at.`}
      error={reopen.error}
      confirm={
        <ConfirmButton
          label="Reopen deal"
          isPending={reopen.isPending}
          onClick={() =>
            reopen.mutate(
              { deal },
              {
                onSuccess: () => {
                  toast.success("Deal reopened");
                  onClose();
                },
              },
            )
          }
        />
      }
    />
  );
}

/** Mounted only while an action waits, so each opens with an empty form. */
export function DealStageDialogs({
  action,
  onClose,
}: {
  action: StageAction | null;
  onClose: () => void;
}) {
  if (!action) return null;
  switch (action.kind) {
    case "back":
      return <BackDialog action={action} onClose={onClose} />;
    case "lose":
      return <LoseDialog deal={action.deal} onClose={onClose} />;
    case "reopen":
      return <ReopenDialog deal={action.deal} onClose={onClose} />;
  }
}
