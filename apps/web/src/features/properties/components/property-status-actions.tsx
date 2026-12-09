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
import { FormError } from "@/features/auth/components/form-error";
import type { PropertyStatus } from "@/lib/status-colors";
import { describePropertyError, publishProblems } from "../error-messages";
import { useChangePropertyStatus } from "../hooks/use-properties";
import type { PropertyDetail } from "../types";

interface ActionCopy {
  button: string;
  title: string;
  description: string;
  done: string;
  isDestructive: boolean;
}

/** One entry per status an agent can move a listing to (properties.md §3). */
const ACTIONS: Partial<Record<PropertyStatus, ActionCopy>> = {
  AVAILABLE: {
    button: "Publish",
    title: "Publish this listing?",
    description:
      "It becomes available, and other agents can see it and book viewings for their clients.",
    done: "Listing published",
    isDestructive: false,
  },
  RESERVED: {
    button: "Mark reserved",
    title: "Mark this listing as reserved?",
    description:
      "A buyer or tenant has reserved it. It stays visible to agents.",
    done: "Listing reserved",
    isDestructive: false,
  },
  UNDER_OFFER: {
    button: "Mark under offer",
    title: "Mark this listing as under offer?",
    description: "An offer is being negotiated. It stays visible to agents.",
    done: "Listing under offer",
    isDestructive: false,
  },
  WITHDRAWN: {
    button: "Withdraw",
    title: "Withdraw this listing?",
    description:
      "It is taken off the market and other agents no longer see it. You can relist it as a draft later.",
    done: "Listing withdrawn",
    isDestructive: true,
  },
  DRAFT: {
    button: "Relist as draft",
    title: "Relist this listing as a draft?",
    description:
      "It becomes a draft again, so you can update it before publishing.",
    done: "Listing moved to drafts",
    isDestructive: false,
  },
};

/** The status buttons of the agent's own listing, each with a confirmation. */
export function PropertyStatusActions({
  property,
}: {
  property: PropertyDetail;
}) {
  const [target, setTarget] = useState<PropertyStatus | null>(null);
  const change = useChangePropertyStatus(property.id);
  const actions = property.nextStatuses.filter((status) => ACTIONS[status]);
  const copy = target ? ACTIONS[target] : undefined;
  const problems = publishProblems(change.error);

  function confirm() {
    if (!target || !copy) return;
    change.mutate(target, {
      onSuccess: () => {
        toast.success(copy.done);
        setTarget(null);
      },
    });
  }

  if (actions.length === 0) return null;
  return (
    <>
      {actions.map((status, index) => (
        <Button
          key={status}
          // The forward move is the primary action; withdrawing is not.
          variant={
            index === 0 && status !== "WITHDRAWN" ? "default" : "outline"
          }
          onClick={() => {
            change.reset();
            setTarget(status);
          }}
        >
          {ACTIONS[status]?.button}
        </Button>
      ))}
      <AlertDialog
        open={target !== null}
        onOpenChange={(open) => !open && setTarget(null)}
      >
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{copy?.title}</AlertDialogTitle>
            <AlertDialogDescription>{copy?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          {problems.length > 0 ? (
            <div role="alert" className="flex flex-col gap-2 text-sm">
              <p className="font-medium">Before it can go live:</p>
              <ul className="list-disc pl-5 text-muted-foreground">
                {problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            </div>
          ) : (
            change.error && (
              <FormError error={describePropertyError(change.error)} />
            )
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              variant={copy?.isDestructive ? "destructive" : "default"}
              disabled={change.isPending}
              aria-busy={change.isPending}
              onClick={confirm}
            >
              {change.isPending && (
                <Loader2 className="animate-spin" aria-hidden="true" />
              )}
              {copy?.button}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
