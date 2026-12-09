"use client";

import { Link2, Link2Off, MessageSquare } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId } from "react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { PortalRecordKind } from "../api/messages-api";
import { describeMessagesError } from "../error-messages";
import {
  useOpenConversation,
  usePortalLogin,
  usePortalLoginWrite,
} from "../hooks/use-messages";

/**
 * "Portal login" on a client or owner page (messages.md §2): who can sign
 * in as this contact, linking a same-email account, and messaging them.
 */
export function PortalLoginPanel({
  kind,
  recordId,
  mode,
}: {
  kind: PortalRecordKind;
  recordId: string;
  mode: "agent" | "admin";
}) {
  const headingId = useId();
  const router = useRouter();
  const state = usePortalLogin(kind, recordId);
  const write = usePortalLoginWrite(kind, recordId);
  const open = useOpenConversation();
  const data = state.data;

  const act = (action: "link" | "unlink") =>
    write.mutate(action, {
      onSuccess: () =>
        toast.success(
          action === "link" ? "Portal login linked" : "Portal login unlinked",
        ),
      onError: (error) => toast.error(describeMessagesError(error).message),
    });

  const message = () =>
    open.mutate(
      kind === "clients" ? { clientId: recordId } : { ownerId: recordId },
      {
        onSuccess: (conversation) =>
          router.push(`/messages?c=${conversation.id}`),
        onError: (error) => toast.error(describeMessagesError(error).message),
      },
    );

  let text: React.ReactNode;
  if (!data) {
    text = state.error ? (
      <span className="text-muted-foreground">Not available.</span>
    ) : (
      <Skeleton className="h-5 w-56" />
    );
  } else if (data.linked) {
    text = (
      <span>
        Linked to {data.linked.email}
        {!data.linked.active && " (account suspended)"}
      </span>
    );
  } else if (data.candidate) {
    text = (
      <span>
        Not linked. {data.candidate.email} has a portal account with this email.
      </span>
    );
  } else {
    text = (
      <span className="text-muted-foreground">
        Not linked. No portal account uses this email yet.
      </span>
    );
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex max-w-3xl flex-col gap-3"
    >
      <h2 id={headingId} className="text-lg font-semibold">
        Portal login
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4 text-sm">
        {text}
        <div className="flex flex-wrap gap-2">
          {data?.canLink && (
            <Button
              variant="outline"
              disabled={write.isPending}
              onClick={() => act("link")}
            >
              <Link2 aria-hidden="true" />
              Link this account
            </Button>
          )}
          {data?.canUnlink && (
            <Button
              variant="outline"
              disabled={write.isPending}
              onClick={() => act("unlink")}
            >
              <Link2Off aria-hidden="true" />
              Unlink
            </Button>
          )}
          {mode === "agent" && data?.linked?.active && (
            <Button disabled={open.isPending} onClick={message}>
              <MessageSquare aria-hidden="true" />
              Message
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
