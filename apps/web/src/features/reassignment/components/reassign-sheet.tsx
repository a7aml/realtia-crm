"use client";

import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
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
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { FormError } from "@/features/auth/components/form-error";
import { describeError } from "@/features/auth/error-messages";
import { useActiveAgentOptions } from "@/features/agents/hooks/use-agents";
import { ApiError } from "@/lib/api-error";
import { formatCount, formatRelativeDateTime } from "@/lib/format";
import type {
  ConflictDecision,
  ReassignCounts,
  ReassignReport,
  ReassignRequest,
} from "../api/reassignment-api";
import {
  useConfirm,
  usePreview,
  useReassignJob,
} from "../hooks/use-reassignment";

const COUNT_LABELS: [keyof ReassignCounts, string][] = [
  ["clients", "Clients"],
  ["owners", "Owners"],
  ["properties", "Properties"],
  ["openDeals", "Open deals"],
  ["upcomingViewings", "Upcoming viewings"],
  ["openTasks", "Open tasks"],
];

const MESSAGES: Record<string, string> = {
  REASSIGN_INVALID_TARGET:
    "Choose an active agent who doesn't already own these records.",
  REASSIGN_PREVIEW_STALE: "Records changed since the preview. Preview again.",
  REASSIGN_NOTHING_TO_MOVE: "There is nothing to move.",
  REASSIGN_JOB_RUNNING:
    "A reassignment of this agent's work is already running.",
};

function describe(error: unknown) {
  if (error instanceof ApiError) {
    const message = MESSAGES[error.code];
    if (message) {
      const names = error.details
        .filter((detail) => detail.field === "records")
        .map((detail) => detail.message);
      return {
        message: names.length ? `${message} (${names.join(", ")})` : message,
      };
    }
  }
  return describeError(error);
}

function Counts({ counts }: { counts: ReassignCounts | ReassignReport }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-2">
      {COUNT_LABELS.map(([key, label]) => (
        <div key={key} className="flex justify-between gap-2 text-sm">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-medium tabular-nums">
            {formatCount(counts[key])}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function JobProgress({ jobId }: { jobId: string }) {
  const job = useReassignJob(jobId);
  const data = job.data;
  if (!data) return <Loader2 className="animate-spin" aria-label="Loading" />;
  const percent = data.totalRoots
    ? Math.round((data.doneRoots / data.totalRoots) * 100)
    : 0;
  if (data.status === "FAILED") {
    return (
      <p role="alert" className="text-sm text-destructive">
        The reassignment stopped: {data.error ?? "unknown error"}. What moved
        stays moved; start it again to finish.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        {data.status === "COMPLETED"
          ? "Done."
          : `Moving in the background: ${data.doneRoots} of ${data.totalRoots} clients and owners.`}
      </p>
      <Progress value={percent} aria-label="Reassignment progress" />
      {data.status === "COMPLETED" && data.report && (
        <Counts counts={data.report} />
      )}
    </div>
  );
}

/** Mounted only while open, so every opening starts from the first step. */
function ReassignFlow({
  request,
  excludeAgentId,
  onDone,
}: {
  request: ReassignRequest;
  excludeAgentId?: string;
  onDone: () => void;
}) {
  const agents = useActiveAgentOptions();
  const [target, setTarget] = useState("");
  const [decisions, setDecisions] = useState<Record<string, ConflictDecision>>(
    {},
  );
  const preview = usePreview();
  const confirm = useConfirm();
  const result = confirm.data;
  const items = (agents.data ?? []).filter(
    (agent) => agent.value !== excludeAgentId,
  );
  const conflicts = preview.data?.conflicts ?? [];
  const undecided = conflicts.some(
    (conflict) => !decisions[conflict.viewingId],
  );

  if (result) {
    return (
      <div className="flex flex-col gap-4 px-4">
        {result.status === "COMPLETED" && result.report ? (
          <>
            <p className="flex items-center gap-2 text-sm font-medium">
              <CheckCircle2
                className="size-4 text-primary"
                aria-hidden="true"
              />
              Moved to {preview.data?.target.firstName}{" "}
              {preview.data?.target.lastName}.
            </p>
            <Counts counts={result.report} />
            {result.report.cancelledViewings > 0 && (
              <p className="text-sm text-muted-foreground">
                {result.report.cancelledViewings} overlapping viewing(s)
                cancelled (reason &ldquo;Reassigned&rdquo;).
              </p>
            )}
          </>
        ) : (
          result.jobId && <JobProgress jobId={result.jobId} />
        )}
        <SheetFooter className="flex-row justify-end px-0">
          <Button onClick={onDone}>Close</Button>
        </SheetFooter>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 px-4">
      <Field>
        <FieldLabel htmlFor="reassign-target">Move to</FieldLabel>
        <Select
          items={items}
          value={target || null}
          onValueChange={(value) => {
            setTarget(String(value));
            setDecisions({});
            preview.reset();
          }}
        >
          <SelectTrigger id="reassign-target" className="w-full">
            <SelectValue placeholder="Choose an active agent…" />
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
      {preview.error ? <FormError error={describe(preview.error)} /> : null}
      {!preview.data ? (
        <SheetFooter className="flex-row justify-end px-0">
          <Button variant="outline" onClick={onDone}>
            Cancel
          </Button>
          <Button
            disabled={!target || preview.isPending}
            aria-busy={preview.isPending}
            onClick={() => preview.mutate({ request, toAgentId: target })}
          >
            {preview.isPending && (
              <Loader2 className="animate-spin" aria-hidden="true" />
            )}
            Preview
          </Button>
        </SheetFooter>
      ) : (
        <>
          <section
            aria-labelledby="reassign-counts"
            className="flex flex-col gap-3"
          >
            <h3 id="reassign-counts" className="text-sm font-semibold">
              What moves
            </h3>
            <Counts counts={preview.data.counts} />
            <p className="text-xs text-muted-foreground">
              Won and lost deals, past viewings, activities and commissions stay
              with the current agent.
              {preview.data.runsAsJob &&
                ` ${formatCount(preview.data.total)} records: this runs in the background.`}
            </p>
          </section>
          {conflicts.length > 0 && (
            <section
              aria-labelledby="reassign-conflicts"
              className="flex flex-col gap-3"
            >
              <h3
                id="reassign-conflicts"
                className="flex items-center gap-2 text-sm font-semibold"
              >
                <AlertTriangle
                  className="size-4 text-status-warning-foreground"
                  aria-hidden="true"
                />
                {conflicts.length} viewing{conflicts.length === 1 ? "" : "s"}{" "}
                overlap the new agent&apos;s calendar
              </h3>
              <ul className="flex flex-col">
                {conflicts.map((conflict, index) => (
                  <li
                    key={conflict.viewingId}
                    className="flex flex-col gap-2 py-3"
                  >
                    {index > 0 && <Separator className="mb-3" />}
                    <span className="text-sm">
                      {formatRelativeDateTime(conflict.scheduledAt)} ·{" "}
                      {conflict.propertyTitle} with {conflict.clientName}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Overlaps {conflict.clashesWith.propertyTitle} at{" "}
                      {formatRelativeDateTime(conflict.clashesWith.scheduledAt)}
                    </span>
                    <RadioGroup
                      aria-label={`Decision for ${conflict.propertyTitle}`}
                      value={decisions[conflict.viewingId] ?? null}
                      onValueChange={(value) =>
                        setDecisions((current) => ({
                          ...current,
                          [conflict.viewingId]: value as ConflictDecision,
                        }))
                      }
                      className="flex gap-6"
                    >
                      <label className="flex items-center gap-2 text-sm">
                        <RadioGroupItem value="KEEP" /> Keep (move as is)
                      </label>
                      <label className="flex items-center gap-2 text-sm">
                        <RadioGroupItem value="CANCEL" /> Cancel it
                      </label>
                    </RadioGroup>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {confirm.error ? <FormError error={describe(confirm.error)} /> : null}
          <SheetFooter className="flex-row justify-end px-0">
            <Button variant="outline" onClick={() => preview.reset()}>
              Back
            </Button>
            <Button
              disabled={undecided || confirm.isPending}
              aria-busy={confirm.isPending}
              title={
                undecided ? "Decide every overlapping viewing first" : undefined
              }
              onClick={() => {
                if (!preview.data) return;
                confirm.mutate(
                  {
                    request,
                    toAgentId: target,
                    snapshot: preview.data.snapshot,
                    decisions,
                  },
                  {
                    onError: (error) => {
                      // A stale preview: take the new numbers before trying again.
                      if (
                        error instanceof ApiError &&
                        error.code === "REASSIGN_PREVIEW_STALE"
                      ) {
                        preview.mutate({ request, toAgentId: target });
                      }
                    },
                  },
                );
              }}
            >
              {confirm.isPending && (
                <Loader2 className="animate-spin" aria-hidden="true" />
              )}
              Move to {preview.data.target.firstName}{" "}
              {preview.data.target.lastName}
            </Button>
          </SheetFooter>
        </>
      )}
    </div>
  );
}

/**
 * Reassign records (docs/business/reassignment.md §5): choose the target →
 * preview counts → resolve conflicts → confirm → result.
 */
export function ReassignSheet({
  open,
  onOpenChange,
  request,
  title,
  description,
  excludeAgentId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  request: ReassignRequest;
  title: string;
  description: string;
  /** The current agent (not offered as the target). */
  excludeAgentId?: string;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        {open && (
          <ReassignFlow
            request={request}
            excludeAgentId={excludeAgentId}
            onDone={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
