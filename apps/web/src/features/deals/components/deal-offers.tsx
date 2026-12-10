"use client";

import { Handshake, Loader2, Plus } from "lucide-react";
import { useState } from "react";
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
import { FormError } from "@/features/auth/components/form-error";
import { formatMoney, formatRelativeDateTime } from "@/lib/format";
import { OFFER_STATUS } from "@/lib/status-colors";
import { dealsApi, type OfferAnswer } from "../api/deals-api";
import { describeDealError } from "../error-messages";
import { useDealWrite } from "../hooks/use-deals";
import type { DealDetail, DealOffer } from "../types";
import { OfferFormSheet } from "./offer-form-sheet";

/** Deal stages that take offers (offers.md §3). */
const OFFER_STAGES = new Set(["NEW", "VIEWING", "OFFER", "NEGOTIATION"]);

const ANSWERS: Record<
  OfferAnswer,
  { label: string; title: string; description: string; done: string }
> = {
  accept: {
    label: "Accept",
    title: "Accept this offer?",
    description:
      "The listing goes under offer. New offers are refused until the deal steps back.",
    done: "Offer accepted",
  },
  reject: {
    label: "Reject",
    title: "Reject this offer?",
    description: "The offer closes. A new offer can be recorded after.",
    done: "Offer rejected",
  },
  withdraw: {
    label: "Withdraw",
    title: "Withdraw this offer?",
    description: "Its party takes the offer back. This can't be undone.",
    done: "Offer withdrawn",
  },
};

const party = (offer: DealOffer) =>
  offer.madeBy === "CLIENT" ? "the client" : "the owner";

function AnswerDialog({
  deal,
  offer,
  answer,
  onClose,
}: {
  deal: DealDetail;
  offer: DealOffer;
  answer: OfferAnswer;
  onClose: () => void;
}) {
  const copy = ANSWERS[answer];
  const write = useDealWrite(() =>
    dealsApi.answerOffer(deal.id, offer.id, answer),
  );
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.title}</AlertDialogTitle>
          <AlertDialogDescription>
            {formatMoney(offer.amount)} from {party(offer)}. {copy.description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {write.error ? (
          <FormError error={describeDealError(write.error)} />
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant={answer === "accept" ? "default" : "destructive"}
            disabled={write.isPending}
            aria-busy={write.isPending}
            onClick={() =>
              write.mutate(undefined, {
                onSuccess: () => {
                  toast.success(copy.done);
                  onClose();
                },
              })
            }
          >
            {write.isPending && (
              <Loader2 className="animate-spin" aria-hidden="true" />
            )}
            {copy.label}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * The offer chain as a timeline, oldest first (offers.md §5). The deal
 * agent records offers and answers the pending one; others only read.
 */
export function DealOffers({ deal }: { deal: DealDetail }) {
  const [sheet, setSheet] = useState<{ counterTo?: DealOffer } | null>(null);
  const [answer, setAnswer] = useState<{
    offer: DealOffer;
    answer: OfferAnswer;
  } | null>(null);
  const isDealAgent = deal.access === "deal-agent";
  const takesOffers = OFFER_STAGES.has(deal.stage);
  const hasPending = deal.offers.some((offer) => offer.status === "PENDING");
  const hasAccepted = deal.offers.some((offer) => offer.status === "ACCEPTED");
  const canRecord = isDealAgent && takesOffers && !hasPending && !hasAccepted;
  const expired = (offer: DealOffer) =>
    offer.expiresAt !== null && new Date(offer.expiresAt) <= new Date();

  return (
    <section
      aria-labelledby="offers-heading"
      className="flex max-w-3xl flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="offers-heading" className="text-lg font-semibold">
          Offers
        </h2>
        {canRecord && (
          <Button variant="outline" onClick={() => setSheet({})}>
            <Plus aria-hidden="true" />
            Record offer
          </Button>
        )}
      </div>
      {isDealAgent && hasAccepted && takesOffers && (
        <p className="text-sm text-muted-foreground">
          An offer is accepted. Move the deal back a stage to take new offers.
        </p>
      )}
      {deal.offers.length === 0 ? (
        <EmptyState
          icon={Handshake}
          title="No offers yet"
          description={
            canRecord
              ? "Record the first offer; the deal moves to Offer."
              : "Offers and counter-offers appear here as a timeline."
          }
        />
      ) : (
        <ol className="flex flex-col border-l pl-4">
          {deal.offers.map((offer) => {
            const status = OFFER_STATUS[offer.status];
            const answerable =
              isDealAgent &&
              offer.status === "PENDING" &&
              !expired(offer) &&
              deal.moves.canLose;
            return (
              <li key={offer.id} className="flex flex-col gap-1 pb-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums">
                    {formatMoney(offer.amount)}
                    {deal.dealType === "RENT" ? " / month" : ""}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {offer.parentOfferId ? "Counter by" : "Offer by"}{" "}
                    {party(offer)}
                  </span>
                  <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                </div>
                <span className="text-xs text-muted-foreground">
                  {formatRelativeDateTime(offer.createdAt)}
                  {offer.expiresAt &&
                    ` · ${expired(offer) ? "Expired" : "Expires"} ${formatRelativeDateTime(offer.expiresAt)}`}
                </span>
                {offer.conditions && (
                  <p className="text-sm whitespace-pre-line">
                    {offer.conditions}
                  </p>
                )}
                {offer.note && (
                  <p className="text-sm text-muted-foreground">{offer.note}</p>
                )}
                {answerable && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {takesOffers && (
                      <>
                        <Button
                          onClick={() => setAnswer({ offer, answer: "accept" })}
                        >
                          Accept
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => setSheet({ counterTo: offer })}
                        >
                          Counter
                        </Button>
                      </>
                    )}
                    <Button
                      variant="outline"
                      onClick={() => setAnswer({ offer, answer: "reject" })}
                    >
                      Reject
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => setAnswer({ offer, answer: "withdraw" })}
                    >
                      Withdraw
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {isDealAgent && (
        <OfferFormSheet
          deal={deal}
          counterTo={sheet?.counterTo}
          open={sheet !== null}
          onOpenChange={(open) => !open && setSheet(null)}
        />
      )}
      {answer && (
        <AnswerDialog
          deal={deal}
          offer={answer.offer}
          answer={answer.answer}
          onClose={() => setAnswer(null)}
        />
      )}
    </section>
  );
}
