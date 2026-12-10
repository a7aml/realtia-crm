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
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/features/auth/components/form-error";
import type { ClientStatus } from "@/lib/status-colors";
import { describeClientError, fieldErrors } from "../error-messages";
import { useChangeClientStatus } from "../hooks/use-clients";
import type { ClientDetail } from "../types";

interface ActionCopy {
  button: string;
  title: string;
  description: string;
  done: string;
  isDestructive: boolean;
}

/** One entry per status an agent can move a client to (clients.md §4). */
const ACTIONS: Record<ClientStatus, ActionCopy> = {
  ACTIVE: {
    button: "Mark active",
    title: "Mark this client as active?",
    description:
      "You are working with them now. Their first viewing also does this automatically.",
    done: "Client marked active",
    isDestructive: false,
  },
  CLOSED: {
    button: "Close",
    title: "Close this client?",
    description: "They found what they were looking for. This can't be undone.",
    done: "Client closed",
    isDestructive: false,
  },
  LOST: {
    button: "Mark lost",
    title: "Mark this client as lost?",
    description:
      "Say why, so the agency can learn from it. You can reopen them later.",
    done: "Client marked lost",
    isDestructive: true,
  },
  LEAD: {
    button: "Reopen",
    title: "Reopen this client?",
    description: "They become a lead again, and the lost reason is cleared.",
    done: "Client reopened",
    isDestructive: false,
  },
};

/** Status buttons of the agent's own client, each with a confirmation. */
export function ClientStatusActions({ client }: { client: ClientDetail }) {
  const [target, setTarget] = useState<ClientStatus | null>(null);
  const [reason, setReason] = useState("");
  const change = useChangeClientStatus(client.id);
  const copy = target ? ACTIONS[target] : undefined;
  const reasonError = fieldErrors(change.error).lostReason;

  if (client.nextStatuses.length === 0) return null;
  return (
    <>
      {client.nextStatuses.map((status) => (
        <Button
          key={status}
          variant="outline"
          onClick={() => {
            change.reset();
            setReason("");
            setTarget(status);
          }}
        >
          {ACTIONS[status].button}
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
          {target === "LOST" && (
            <Field data-invalid={Boolean(reasonError)}>
              <FieldLabel htmlFor="lostReason">
                Why was the client lost?
              </FieldLabel>
              <Textarea
                id="lostReason"
                rows={3}
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                aria-invalid={Boolean(reasonError)}
              />
              <FieldError
                errors={[reasonError ? { message: reasonError } : undefined]}
              />
            </Field>
          )}
          {change.error && !reasonError && (
            <FormError error={describeClientError(change.error)} />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              variant={copy?.isDestructive ? "destructive" : "default"}
              disabled={change.isPending}
              aria-busy={change.isPending}
              onClick={() => {
                if (!target || !copy) return;
                change.mutate(
                  {
                    status: target,
                    ...(target === "LOST" ? { lostReason: reason } : {}),
                  },
                  {
                    onSuccess: () => {
                      toast.success(copy.done);
                      setTarget(null);
                    },
                  },
                );
              }}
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
