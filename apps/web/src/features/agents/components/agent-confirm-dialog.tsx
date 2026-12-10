"use client";

import { Loader2 } from "lucide-react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { FormError } from "@/features/auth/components/form-error";
import { formatCount } from "@/lib/format";
import { describeAgentError } from "../error-messages";
import {
  useDeleteAgent,
  useOpenRecords,
  useReactivateAgent,
  useResetAgentPassword,
  useSuspendAgent,
} from "../hooks/use-agents";
import { type AgentSummary, agentName } from "../types";

export type AgentAction = "suspend" | "reactivate" | "reset" | "delete";

interface ActionCopy {
  title: (name: string) => string;
  description: (name: string) => string;
  confirm: string;
  done: (name: string) => string;
  destructive: boolean;
}

const COPY: Record<AgentAction, ActionCopy> = {
  suspend: {
    title: (name) => `Suspend ${name}?`,
    description: (name) =>
      `${name} is signed out everywhere and can't sign in. Their clients, owners, properties and deals stay as they are; reassign them separately.`,
    confirm: "Suspend agent",
    done: (name) => `${name} suspended`,
    destructive: true,
  },
  reactivate: {
    title: (name) => `Reactivate ${name}?`,
    description: (name) => `${name} can sign in again with their password.`,
    confirm: "Reactivate agent",
    done: (name) => `${name} reactivated`,
    destructive: false,
  },
  reset: {
    title: (name) => `Reset the password for ${name}?`,
    description: (name) =>
      `${name} is signed out everywhere and must sign in with a new temporary password, then choose their own.`,
    confirm: "Reset password",
    done: (name) => `Password reset for ${name}`,
    destructive: false,
  },
  delete: {
    title: (name) => `Delete ${name}?`,
    description: (name) =>
      `${name}'s account is removed for good. Only agents who never signed in and have no records can be deleted.`,
    confirm: "Delete agent",
    done: (name) => `${name} deleted`,
    destructive: true,
  },
};

function OpenRecordsSummary({ agentId }: { agentId: string }) {
  const { data, error } = useOpenRecords(agentId, true);
  if (error) {
    return (
      <p className="text-sm text-muted-foreground">
        Open records could not be counted.
      </p>
    );
  }
  if (!data) {
    return (
      <Skeleton className="h-16 w-full" aria-label="Counting open records" />
    );
  }
  const rows = [
    ["Active clients", data.clients],
    ["Owners", data.owners],
    ["Properties", data.properties],
    ["Open deals", data.deals],
  ] as const;
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-md bg-muted px-3 py-2 text-sm">
      {rows.map(([label, count]) => (
        <div key={label} className="flex justify-between gap-2">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-medium tabular-nums">{formatCount(count)}</dd>
        </div>
      ))}
    </dl>
  );
}

function useActionMutation(action: AgentAction) {
  const mutations = {
    suspend: useSuspendAgent(),
    reactivate: useReactivateAgent(),
    reset: useResetAgentPassword(),
    delete: useDeleteAgent(),
  };
  return mutations[action];
}

interface AgentConfirmDialogProps {
  agent: AgentSummary;
  action: AgentAction | null;
  onClose: () => void;
  onPasswordReset?: (temporaryPassword: string) => void;
  onDeleted?: () => void;
}

/** Confirms an account action and names the agent it affects (design rules §5). */
export function AgentConfirmDialog({
  agent,
  action,
  onClose,
  onPasswordReset,
  onDeleted,
}: AgentConfirmDialogProps) {
  const current = action ?? "reactivate";
  const mutation = useActionMutation(current);
  const copy = COPY[current];
  const name = agentName(agent);

  function confirm() {
    mutation.mutate(agent.id, {
      onSuccess: (result) => {
        toast.success(copy.done(name));
        onClose();
        if (current === "reset" && result && "temporaryPassword" in result) {
          onPasswordReset?.(result.temporaryPassword);
        }
        if (current === "delete") onDeleted?.();
      },
    });
  }

  return (
    <AlertDialog
      open={action !== null}
      onOpenChange={(open) => {
        if (!open) {
          mutation.reset();
          onClose();
        }
      }}
    >
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{copy.title(name)}</AlertDialogTitle>
          <AlertDialogDescription>
            {copy.description(name)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {action === "suspend" && <OpenRecordsSummary agentId={agent.id} />}
        {mutation.error && (
          <FormError error={describeAgentError(mutation.error)} />
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant={copy.destructive ? "destructive" : "default"}
            disabled={mutation.isPending}
            aria-busy={mutation.isPending}
            onClick={confirm}
          >
            {mutation.isPending && (
              <Loader2 className="animate-spin" aria-hidden="true" />
            )}
            {copy.confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
