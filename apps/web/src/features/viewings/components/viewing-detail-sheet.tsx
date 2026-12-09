"use client";

import { CalendarClock, Star } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { toast } from "@/lib/toast";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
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
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/features/auth/components/form-error";
import { formatDayLong, formatTime } from "@/lib/format";
import { VIEWING_STATUS, type ViewingStatus } from "@/lib/status-colors";
import { describeViewingError } from "../error-messages";
import { useChangeViewingStatus, useSaveFeedback } from "../hooks/use-viewings";
import { personName, type Viewing, type ViewingsMode } from "../types";
import { ViewingFormSheet } from "./viewing-form-sheet";

const DONE: Record<ViewingStatus, string> = {
  REQUESTED: "Viewing requested",
  CONFIRMED: "Viewing confirmed",
  COMPLETED: "Viewing completed",
  CANCELLED: "Viewing cancelled",
  NO_SHOW: "Marked as a no-show",
};

const ACTION_LABELS: Record<ViewingStatus, string> = {
  REQUESTED: "Requested",
  CONFIRMED: "Confirm",
  COMPLETED: "Mark completed",
  CANCELLED: "Cancel viewing",
  NO_SHOW: "Mark no-show",
};

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-4">
      <dt className="w-28 shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm break-words whitespace-pre-line">{children}</dd>
    </div>
  );
}

/** Status buttons; cancelling asks for the reason first. */
function StatusActions({ viewing }: { viewing: Viewing }) {
  const change = useChangeViewingStatus(viewing.id);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const move = (status: ViewingStatus, cancelReason?: string) =>
    change.mutate(
      { status, ...(cancelReason ? { cancelReason } : {}) },
      { onSuccess: () => toast.success(DONE[status]) },
    );
  if (viewing.nextStatuses.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {viewing.nextStatuses
          .filter((status) => status !== "CANCELLED")
          .map((status) => (
            <Button
              key={status}
              variant={
                status === "CONFIRMED" || status === "COMPLETED"
                  ? "default"
                  : "outline"
              }
              disabled={change.isPending}
              onClick={() => move(status)}
            >
              {ACTION_LABELS[status]}
            </Button>
          ))}
        {viewing.nextStatuses.includes("CANCELLED") && !cancelling && (
          <Button variant="outline" onClick={() => setCancelling(true)}>
            {ACTION_LABELS.CANCELLED}
          </Button>
        )}
      </div>
      {cancelling && (
        <Field>
          <FieldLabel htmlFor="cancelReason">Why is it cancelled?</FieldLabel>
          <Textarea
            id="cancelReason"
            rows={2}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <div className="flex gap-2">
            <Button
              variant="destructive"
              disabled={!reason.trim() || change.isPending}
              onClick={() => move("CANCELLED", reason.trim())}
            >
              Cancel viewing
            </Button>
            <Button variant="ghost" onClick={() => setCancelling(false)}>
              Keep it
            </Button>
          </div>
        </Field>
      )}
      {change.error && <FormError error={describeViewingError(change.error)} />}
    </div>
  );
}

function FeedbackForm({ viewing }: { viewing: Viewing }) {
  const save = useSaveFeedback(viewing.id);
  const [feedback, setFeedback] = useState(viewing.feedback ?? "");
  const [rating, setRating] = useState(
    viewing.rating ? String(viewing.rating) : "",
  );
  const ratings = [5, 4, 3, 2, 1].map((value) => ({
    value: String(value),
    label: `${value} of 5`,
  }));
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(
          { feedback: feedback.trim(), rating: Number(rating) },
          { onSuccess: () => toast.success("Feedback saved") },
        );
      }}
    >
      <Field>
        <FieldLabel htmlFor="feedback">How did it go?</FieldLabel>
        <Textarea
          id="feedback"
          rows={3}
          maxLength={2000}
          value={feedback}
          onChange={(event) => setFeedback(event.target.value)}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="rating">Client&apos;s rating</FieldLabel>
        <Select
          items={ratings}
          value={rating || null}
          onValueChange={(next) => setRating(String(next))}
        >
          <SelectTrigger id="rating" className="w-40">
            <SelectValue placeholder="Choose…" />
          </SelectTrigger>
          <SelectContent>
            {ratings.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError
          errors={[save.error ? describeViewingError(save.error) : undefined]}
        />
      </Field>
      <Button
        type="submit"
        className="w-fit"
        disabled={!feedback.trim() || !rating || save.isPending}
      >
        <Star aria-hidden="true" />
        Save feedback
      </Button>
    </form>
  );
}

/** One viewing, opened from the calendar or a list (viewings.md §7). */
export function ViewingDetailSheet({
  viewing,
  mode,
  onOpenChange,
}: {
  viewing: Viewing | null;
  mode: ViewingsMode;
  onOpenChange: (open: boolean) => void;
}) {
  const [rescheduling, setRescheduling] = useState(false);
  const basePath = mode === "admin" ? "/admin" : "";
  const status = viewing ? VIEWING_STATUS[viewing.status] : undefined;
  return (
    <>
      <Sheet open={viewing !== null} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {viewing && status && (
            <>
              <SheetHeader>
                <div className="flex flex-wrap items-center gap-3 pr-8">
                  <SheetTitle>{viewing.property.title}</SheetTitle>
                  <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                </div>
                <SheetDescription>
                  {formatDayLong(new Date(viewing.scheduledAt))},{" "}
                  {formatTime(viewing.scheduledAt)} –{" "}
                  {formatTime(viewing.endsAt)}
                </SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-6 px-4 pb-6">
                <dl className="flex flex-col">
                  <Row label="Listing">
                    <Link
                      href={`${basePath}/properties/${viewing.property.id}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {viewing.property.title}
                    </Link>
                  </Row>
                  <Separator />
                  <Row label="Client">
                    {viewing.client ? (
                      <Link
                        href={`${basePath}/clients/${viewing.client.id}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {personName(viewing.client)}
                      </Link>
                    ) : (
                      "Another agent's client"
                    )}
                  </Row>
                  {!viewing.isMine && (
                    <>
                      <Separator />
                      <Row label="Booked by">{personName(viewing.agent)}</Row>
                    </>
                  )}
                  {viewing.notes && (
                    <>
                      <Separator />
                      <Row label="Notes">{viewing.notes}</Row>
                    </>
                  )}
                  {viewing.cancelReason && viewing.status === "CANCELLED" && (
                    <>
                      <Separator />
                      <Row label="Cancelled">{viewing.cancelReason}</Row>
                    </>
                  )}
                  {viewing.feedback && (
                    <>
                      <Separator />
                      <Row label="Feedback">{`${viewing.feedback}${viewing.rating ? ` (${viewing.rating} of 5)` : ""}`}</Row>
                    </>
                  )}
                </dl>
                <StatusActions
                  key={viewing.id + viewing.status}
                  viewing={viewing}
                />
                {viewing.canReschedule && (
                  <Button
                    variant="outline"
                    className="w-fit"
                    onClick={() => setRescheduling(true)}
                  >
                    <CalendarClock aria-hidden="true" />
                    Reschedule
                  </Button>
                )}
                {viewing.canGiveFeedback && (
                  <FeedbackForm key={viewing.id} viewing={viewing} />
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      {viewing?.canReschedule && (
        <ViewingFormSheet
          open={rescheduling}
          onOpenChange={setRescheduling}
          viewing={viewing}
        />
      )}
    </>
  );
}
