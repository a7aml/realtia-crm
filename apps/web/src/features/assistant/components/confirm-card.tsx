"use client";

import { Check, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LOST_REASON_LABELS, type LostReason } from "@/features/deals/types";
import { DEAL_STAGE, type DealStage } from "@/lib/status-colors";
import { toast } from "@/lib/toast";
import { describeAssistantError } from "../error-messages";
import { useCancelAction, useConfirmAction } from "../hooks/use-assistant";
import type { ConfirmCard as Card } from "../types";

const stageLabel = (value: unknown) =>
  typeof value === "string" && value in DEAL_STAGE
    ? DEAL_STAGE[value as DealStage].label
    : String(value ?? "");

const reasonLabel = (value: unknown) =>
  typeof value === "string" && value in LOST_REASON_LABELS
    ? LOST_REASON_LABELS[value as LostReason]
    : String(value ?? "");

/** Every value the change will use, so the agent sees exactly what runs. */
function rowsOf(summary: Record<string, unknown>): [string, string][] {
  const rows: [string, string][] = [];
  if (summary.deal) rows.push(["Deal", String(summary.deal)]);
  if (summary.from) rows.push(["From", stageLabel(summary.from)]);
  if (summary.to) rows.push(["To", stageLabel(summary.to)]);
  if (summary.lost_reason) {
    rows.push(["Reason", reasonLabel(summary.lost_reason)]);
  }
  if (summary.note) rows.push(["Note", String(summary.note)]);
  return rows;
}

interface ConfirmCardProps {
  card: Card;
  readOnly: boolean;
}

/** ai-assistant.md §4: nothing changes until the agent presses Confirm. */
export function ConfirmCard({ card, readOnly }: ConfirmCardProps) {
  const confirm = useConfirmAction();
  const cancel = useCancelAction();
  const busy = confirm.isPending || cancel.isPending;
  const onError = (error: unknown) =>
    toast.error(describeAssistantError(error).message);

  return (
    <section
      aria-label="Change waiting for your confirmation"
      className="flex flex-col gap-3 rounded-lg border p-4"
    >
      <h3 className="text-sm font-medium">Change the deal stage?</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {rowsOf(card.summary).map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
      </dl>
      {card.isPending && !readOnly ? (
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={busy}
            onClick={() => confirm.mutate(card.actionId, { onError })}
          >
            {confirm.isPending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Check aria-hidden="true" />
            )}
            Confirm
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => cancel.mutate(card.actionId, { onError })}
          >
            <X aria-hidden="true" />
            Cancel
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          {card.isPending
            ? "Waiting for the agent's confirmation."
            : "No longer waiting for confirmation."}
        </p>
      )}
    </section>
  );
}
