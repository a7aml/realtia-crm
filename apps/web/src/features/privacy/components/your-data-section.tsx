"use client";

import { Download, FileDown, Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { SectionError } from "@/components/data-states";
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { FormError } from "@/features/auth/components/form-error";
import { formatDate, formatLogTime } from "@/lib/format";
import {
  useCancelErasure,
  useDownloadMyCopy,
  useMyPrivacyRequests,
  useRequestCopy,
  useRequestErasure,
} from "../api";
import { describePrivacyError } from "../error-messages";
import type { MyPrivacyRequest } from "../types";

/** What a request's row says, in the person's words (pdpa.md §2–3). */
function describe(request: MyPrivacyRequest): {
  title: string;
  detail: string;
  tone: "success" | "info" | "warning" | "danger" | "neutral";
  badge: string;
} {
  if (request.kind === "ACCESS") {
    const title = "Copy of your data";
    switch (request.status) {
      case "PENDING":
        return {
          title,
          detail: "Being prepared. This takes about a minute.",
          tone: "info",
          badge: "Preparing",
        };
      case "COMPLETED":
        return request.downloadable
          ? {
              title,
              detail: `Ready. Download it by ${formatDate(request.fileExpiresAt ?? request.createdAt)}.`,
              tone: "success",
              badge: "Ready",
            }
          : {
              title,
              detail: "Deleted after 7 days. Ask for a new copy.",
              tone: "neutral",
              badge: "Expired",
            };
      default:
        return {
          title,
          detail: "Something went wrong. Ask for a new copy.",
          tone: "danger",
          badge: "Failed",
        };
    }
  }
  const title = "Delete your account and data";
  switch (request.status) {
    case "PENDING":
      return {
        title,
        detail:
          "Waiting for the agency. We answer within 30 days, and you can cancel until then.",
        tone: "warning",
        badge: "Waiting",
      };
    case "REFUSED":
      return {
        title,
        detail: request.refusalReason ?? "The agency refused the request.",
        tone: "danger",
        badge: "Refused",
      };
    case "CANCELLED":
      return {
        title,
        detail: "You cancelled this request.",
        tone: "neutral",
        badge: "Cancelled",
      };
    default:
      return { title, detail: "", tone: "neutral", badge: request.status };
  }
}

function RequestRow({ request }: { request: MyPrivacyRequest }) {
  const download = useDownloadMyCopy();
  const cancel = useCancelErasure();
  const text = describe(request);
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{text.title}</span>
          <StatusBadge tone={text.tone}>{text.badge}</StatusBadge>
        </div>
        <span className="text-sm text-muted-foreground">{text.detail}</span>
        <span className="text-xs text-muted-foreground">
          Asked {formatLogTime(request.createdAt)}
        </span>
      </div>
      {request.downloadable && (
        <Button
          variant="outline"
          disabled={download.isPending}
          onClick={() =>
            download.mutate(request.id, {
              onError: (error) =>
                toast.error(describePrivacyError(error).message),
            })
          }
        >
          <Download aria-hidden="true" />
          Download
        </Button>
      )}
      {request.kind === "ERASURE" && request.status === "PENDING" && (
        <Button
          variant="outline"
          disabled={cancel.isPending}
          onClick={() =>
            cancel.mutate(request.id, {
              onSuccess: () => toast.success("Request cancelled"),
              onError: (error) =>
                toast.error(describePrivacyError(error).message),
            })
          }
        >
          Cancel request
        </Button>
      )}
    </li>
  );
}

function EraseDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const erase = useRequestErasure();
  const [email, setEmail] = useState("");
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          erase.reset();
          setEmail("");
        }
        onOpenChange(next);
      }}
    >
      <AlertDialogContent className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            erase.mutate(email, {
              onSuccess: () => {
                toast.success("Request sent to the agency");
                onOpenChange(false);
                setEmail("");
              },
            });
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account and data?</AlertDialogTitle>
            <AlertDialogDescription>
              The agency reviews your request within 30 days. Once approved, you
              are signed out, your account is closed, and your messages,
              documents and contact details are deleted. This cannot be undone.
              Records the law asks us to keep (deals and contracts) stay, with
              no name on them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field>
            <FieldLabel htmlFor="erase-email">
              Type your account email to confirm
            </FieldLabel>
            <Input
              id="erase-email"
              type="email"
              autoComplete="off"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          {erase.error && (
            <FormError error={describePrivacyError(erase.error)} />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Keep my account</AlertDialogCancel>
            <Button
              type="submit"
              variant="destructive"
              disabled={erase.isPending || email.trim() === ""}
              aria-busy={erase.isPending}
            >
              {erase.isPending && (
                <Loader2 className="animate-spin" aria-hidden="true" />
              )}
              Ask to delete
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * pdpa.md §7: "Your data" on the portal Account page. A copy is
 * self-service; deletion waits for the agency.
 */
export function YourDataSection() {
  const requests = useMyPrivacyRequests();
  const copy = useRequestCopy();
  const [erasing, setErasing] = useState(false);
  const rows = requests.data ?? [];
  const building = rows.some(
    (row) => row.kind === "ACCESS" && row.status === "PENDING",
  );
  const erasureOpen = rows.some(
    (row) => row.kind === "ERASURE" && row.status === "PENDING",
  );

  let list: React.ReactNode = null;
  if (requests.error && requests.data === undefined) {
    list = (
      <SectionError
        error={requests.error}
        onRetry={() => void requests.refetch()}
      />
    );
  } else if (requests.data === undefined) {
    list = <Skeleton className="h-16 w-full" aria-label="Loading requests" />;
  } else if (rows.length > 0) {
    list = (
      <ul className="divide-y" aria-label="Your requests">
        {rows.map((request) => (
          <RequestRow key={request.id} request={request} />
        ))}
      </ul>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Your data</h2>
        </CardTitle>
        <CardDescription>
          Get a copy of the personal data the agency holds about you, or ask for
          it to be deleted.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={copy.isPending || building}
            onClick={() =>
              copy.mutate(undefined, {
                onSuccess: () => toast.success("We are preparing your copy"),
                onError: (error) =>
                  toast.error(describePrivacyError(error).message),
              })
            }
          >
            <FileDown aria-hidden="true" />
            {building ? "Preparing your copy…" : "Download my data"}
          </Button>
          <Button
            variant="outline"
            className="text-destructive"
            disabled={erasureOpen}
            onClick={() => setErasing(true)}
          >
            <Trash2 aria-hidden="true" />
            Delete my account and data
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          The copy is a JSON file you can open in any text editor. It lists your
          documents; download them from your Documents page.
        </p>
        <div aria-live="polite">{list}</div>
      </CardContent>
      <EraseDialog open={erasing} onOpenChange={setErasing} />
    </Card>
  );
}
