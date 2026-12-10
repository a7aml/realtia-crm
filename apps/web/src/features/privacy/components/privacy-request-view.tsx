"use client";

import { ArrowLeft, CircleAlert, Download, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { SectionError } from "@/components/data-states";
import { StatusBadge } from "@/components/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/features/auth/components/form-error";
import { formatDate, formatLogTime } from "@/lib/format";
import {
  useApproveErasure,
  useDownloadCopy,
  usePrivacyRequest,
  useRefuseErasure,
} from "../api";
import { describePrivacyError } from "../error-messages";
import {
  KIND_LABELS,
  PRIVACY_BASE,
  type PrivacyCount,
  type PrivacyRequestDetail,
  recordHref,
  STATUS_META,
} from "../types";

const REASON_MAX = 500;

function Rows({ rows }: { rows: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[10rem_1fr]">
      {rows.map((row) => (
        <div key={row.label} className="contents">
          <dt className="text-sm text-muted-foreground">{row.label}</dt>
          <dd className="text-sm">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function CountList({ title, items }: { title: string; items: PrivacyCount[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {items.map((row) => (
              <li key={row.item} className="flex justify-between gap-4">
                <span>{row.item}</span>
                <span className="tabular-nums text-muted-foreground">
                  {row.count}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function ApproveDialog({
  request,
  open,
  onOpenChange,
}: {
  request: PrivacyRequestDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const approve = useApproveErasure(request.id);
  const [name, setName] = useState("");
  const close = (next: boolean) => {
    if (!next) {
      approve.reset();
      setName("");
    }
    onOpenChange(next);
  };
  return (
    <AlertDialog open={open} onOpenChange={close}>
      <AlertDialogContent className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            approve.mutate(name, {
              onSuccess: () => {
                toast.success("Personal data erased");
                close(false);
              },
            });
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Erase {request.personName}?</AlertDialogTitle>
            <AlertDialogDescription>
              Their personal data is removed for good and cannot be brought
              back. Deals, contracts and commissions stay, with no name on them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field>
            <FieldLabel htmlFor="erase-name">
              Type {request.personName} to confirm
            </FieldLabel>
            <Input
              id="erase-name"
              autoComplete="off"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          {approve.error && (
            <FormError error={describePrivacyError(approve.error)} />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
            <Button
              type="submit"
              variant="destructive"
              disabled={approve.isPending || name.trim() === ""}
              aria-busy={approve.isPending}
            >
              {approve.isPending && (
                <Loader2 className="animate-spin" aria-hidden="true" />
              )}
              Erase data
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function RefuseDialog({
  request,
  open,
  onOpenChange,
}: {
  request: PrivacyRequestDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const refuse = useRefuseErasure(request.id);
  const [reason, setReason] = useState("");
  const close = (next: boolean) => {
    if (!next) {
      refuse.reset();
      setReason("");
    }
    onOpenChange(next);
  };
  return (
    <AlertDialog open={open} onOpenChange={close}>
      <AlertDialogContent className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            refuse.mutate(reason.trim(), {
              onSuccess: () => {
                toast.success("Request refused");
                close(false);
              },
            });
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Refuse the request</AlertDialogTitle>
            <AlertDialogDescription>
              {request.preview?.hasLogin
                ? `${request.personName} sees this reason in their notifications.`
                : `${request.personName} has no portal login; tell them the reason yourself.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Field>
            <FieldLabel htmlFor="refuse-reason">Reason</FieldLabel>
            <Textarea
              id="refuse-reason"
              required
              maxLength={REASON_MAX}
              rows={4}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          {refuse.error && (
            <FormError error={describePrivacyError(refuse.error)} />
          )}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
            <Button
              type="submit"
              disabled={refuse.isPending || reason.trim() === ""}
              aria-busy={refuse.isPending}
            >
              {refuse.isPending && (
                <Loader2 className="animate-spin" aria-hidden="true" />
              )}
              Refuse
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ErasurePreview({ request }: { request: PrivacyRequestDetail }) {
  const [approving, setApproving] = useState(false);
  const [refusing, setRefusing] = useState(false);
  const preview = request.preview;
  if (!preview) return null;
  const blocked = preview.blockers.length > 0;
  return (
    <div className="flex flex-col gap-4">
      {blocked && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>The data is still needed</AlertTitle>
          <AlertDescription>
            <p>Close these first, or refuse the request with the reason.</p>
            <ul className="mt-2 list-disc pl-5">
              {preview.blockers.map((blocker) => (
                <li key={`${blocker.kind}-${blocker.id}`}>{blocker.label}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <CountList title="Will be erased" items={preview.erased} />
        <CountList title="Will be kept" items={preview.kept} />
      </div>
      <p className="text-xs text-muted-foreground">
        Audit log rows are kept until their normal retention (24 months, 7 years
        for money records).
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="destructive"
          disabled={blocked}
          onClick={() => setApproving(true)}
        >
          Approve and erase
        </Button>
        <Button variant="outline" onClick={() => setRefusing(true)}>
          Refuse
        </Button>
      </div>
      <ApproveDialog
        request={request}
        open={approving}
        onOpenChange={setApproving}
      />
      <RefuseDialog
        request={request}
        open={refusing}
        onOpenChange={setRefusing}
      />
    </div>
  );
}

/** pdpa.md §3, §7: one request, with the erasure preview and actions. */
export function PrivacyRequestView({ id }: { id: string }) {
  const query = usePrivacyRequest(id);
  const download = useDownloadCopy();
  const back = (
    <Button
      variant="ghost"
      className="w-fit"
      render={<Link href={PRIVACY_BASE} />}
    >
      <ArrowLeft aria-hidden="true" />
      Data requests
    </Button>
  );

  if (query.error && query.data === undefined) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <SectionError
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }
  if (query.data === undefined) {
    return (
      <div className="flex flex-col gap-4" aria-label="Loading request">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 w-full max-w-3xl" />
      </div>
    );
  }

  const request = query.data;
  const status = STATUS_META[request.status];
  const erased = request.kind === "ERASURE" && request.status === "COMPLETED";
  const rows = [
    {
      label: "Person",
      value: erased ? (
        request.personName
      ) : (
        <Link
          href={recordHref(request)}
          className="underline underline-offset-4"
        >
          {request.personName}
        </Link>
      ),
    },
    {
      label: "Record",
      value: request.recordType === "CLIENT" ? "Client" : "Owner",
    },
    { label: "Received", value: formatLogTime(request.createdAt) },
    {
      label: "Due",
      value: (
        <span className={request.overdue ? "font-medium text-destructive" : ""}>
          {formatDate(request.dueAt)}
          {request.overdue && " · Overdue"}
        </span>
      ),
    },
    { label: "Asked by", value: request.requestedByName ?? "—" },
    ...(request.handledByName
      ? [{ label: "Handled by", value: request.handledByName }]
      : []),
    ...(request.completedAt
      ? [{ label: "Closed", value: formatLogTime(request.completedAt) }]
      : []),
    ...(request.refusalReason
      ? [{ label: "Refused because", value: request.refusalReason }]
      : []),
  ];

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        {back}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">
            {KIND_LABELS[request.kind]} request
          </h1>
          <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
        </div>
      </div>
      <Card>
        <CardContent>
          <Rows rows={rows} />
        </CardContent>
      </Card>
      {request.kind === "ACCESS" && (
        <div className="flex flex-wrap items-center gap-3">
          {request.downloadable ? (
            <>
              <Button
                disabled={download.isPending}
                onClick={() =>
                  download.mutate(request.id, {
                    onError: (error) =>
                      toast.error(describePrivacyError(error).message),
                  })
                }
              >
                <Download aria-hidden="true" />
                Download copy
              </Button>
              <span className="text-sm text-muted-foreground">
                JSON file, deleted on{" "}
                {formatDate(request.fileExpiresAt ?? request.createdAt)}. Send
                it to the person; their documents are sent separately.
              </span>
            </>
          ) : (
            <span className="text-sm text-muted-foreground">
              {request.status === "PENDING"
                ? "The copy is being prepared. This takes about a minute."
                : request.status === "COMPLETED"
                  ? "The copy was deleted after 7 days."
                  : "The copy could not be made. Record a new request."}
            </span>
          )}
        </div>
      )}
      {request.kind === "ERASURE" && request.status === "PENDING" && (
        <ErasurePreview request={request} />
      )}
    </div>
  );
}
