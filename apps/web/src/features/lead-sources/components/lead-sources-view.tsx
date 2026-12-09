"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowDown,
  ArrowUp,
  Ellipsis,
  GripVertical,
  Loader2,
  Plus,
  Tags,
} from "lucide-react";
import { type DragEvent, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "@/lib/toast";
import { z } from "zod";
import { cn } from "cn";
import { EmptyState, SectionError } from "@/components/data-states";
import { TableSkeleton } from "@/components/list/table-skeleton";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FormError } from "@/features/auth/components/form-error";
import { SubmitButton } from "@/features/auth/components/submit-button";
import { describeError } from "@/features/auth/error-messages";
import { FilterSelect } from "@/features/clients/components/clients-toolbar";
import { ApiError } from "@/lib/api-error";
import { formatCount, formatPercent } from "@/lib/format";
import type {
  LeadSourceRow,
  StatsPeriod,
  StatsQuery,
} from "../api/lead-sources-api";
import {
  useCreateSource,
  useDeleteSource,
  useLeadSourceStats,
  useRenameSource,
  useReorderSources,
  useSetSourceActive,
} from "../hooks/use-lead-sources-admin";

const PERIODS: { value: StatsPeriod; label: string }[] = [
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "this-quarter", label: "This quarter" },
  { value: "this-year", label: "This year" },
  { value: "custom", label: "Custom range" },
];
const RIGHT = "text-right tabular-nums";
const MESSAGES: Record<string, string> = {
  LEAD_SOURCE_DUPLICATE: "A lead source with this name already exists.",
  LEAD_SOURCE_PROTECTED: '"Other" is always available and cannot change.',
};

function describe(error: unknown) {
  if (error instanceof ApiError && MESSAGES[error.code]) {
    return { message: MESSAGES[error.code] ?? error.message };
  }
  if (error instanceof ApiError && error.code === "LEAD_SOURCE_IN_USE") {
    return { message: error.message };
  }
  return describeError(error);
}

const nameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter a name.")
    .max(100, "Use at most 100 characters."),
});
type NameValues = z.infer<typeof nameSchema>;

/** Create, or rename `source` (lead-sources.md §1). */
function NameSheet({
  source,
  open,
  onOpenChange,
}: {
  source: LeadSourceRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const create = useCreateSource();
  const rename = useRenameSource();
  const mutation = source ? rename : create;
  const form = useForm<NameValues>({
    resolver: zodResolver(nameSchema),
    values: { name: source?.name ?? "" },
  });
  const error = form.formState.errors.name?.message;
  const submit = form.handleSubmit((values) => {
    const done = () => {
      toast.success(source ? "Lead source renamed" : "Lead source added");
      onOpenChange(false);
    };
    if (source) {
      rename.mutate({ id: source.id, name: values.name }, { onSuccess: done });
    } else {
      create.mutate(values.name, { onSuccess: done });
    }
  });
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        create.reset();
        rename.reset();
        onOpenChange(next);
      }}
    >
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>
            {source ? `Rename ${source.name}` : "Add a lead source"}
          </SheetTitle>
          <SheetDescription>
            {source
              ? "Clients who came from it show the new name."
              : "It goes at the end of the list; drag it to reorder."}
          </SheetDescription>
        </SheetHeader>
        <form noValidate onSubmit={submit} className="flex flex-col gap-6 px-4">
          {mutation.error ? (
            <FormError error={describe(mutation.error)} />
          ) : null}
          <Field data-invalid={Boolean(error)}>
            <FieldLabel htmlFor="sourceName">Name</FieldLabel>
            <Input
              id="sourceName"
              maxLength={100}
              placeholder="e.g. PropertyGuru"
              aria-invalid={Boolean(error)}
              {...form.register("name")}
            />
            <FieldError errors={[error ? { message: error } : undefined]} />
          </Field>
          <SheetFooter className="flex-row justify-end px-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <SubmitButton isPending={mutation.isPending}>
              {source ? "Save name" : "Add source"}
            </SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

type Confirm = { kind: "deactivate" | "delete"; source: LeadSourceRow } | null;

function ConfirmDialog({
  confirm,
  onClose,
}: {
  confirm: NonNullable<Confirm>;
  onClose: () => void;
}) {
  const setActive = useSetSourceActive();
  const remove = useDeleteSource();
  const mutation = confirm.kind === "delete" ? remove : setActive;
  const { source } = confirm;
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {confirm.kind === "delete"
              ? `Delete ${source.name}?`
              : `Deactivate ${source.name}?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {confirm.kind === "delete"
              ? "It is removed for good. Only a source no client uses can be deleted."
              : "Agents no longer see it in their forms. Clients who came from it keep it."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {mutation.error ? <FormError error={describe(mutation.error)} /> : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={mutation.isPending}
            aria-busy={mutation.isPending}
            onClick={() => {
              const done = () => {
                toast.success(
                  confirm.kind === "delete"
                    ? `${source.name} deleted`
                    : `${source.name} deactivated`,
                );
                onClose();
              };
              if (confirm.kind === "delete") {
                remove.mutate(source.id, { onSuccess: done });
              } else {
                setActive.mutate(
                  { id: source.id, isActive: false },
                  { onSuccess: done },
                );
              }
            }}
          >
            {mutation.isPending && (
              <Loader2 className="animate-spin" aria-hidden="true" />
            )}
            {confirm.kind === "delete" ? "Delete source" : "Deactivate"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Lead sources for admins (docs/business/lead-sources.md §1). */
export function LeadSourcesView() {
  const [query, setQuery] = useState<StatsQuery>({
    period: "this-month",
    from: "",
    to: "",
  });
  const ready =
    query.period !== "custom" || (query.from !== "" && query.to !== "");
  const applied: StatsQuery = ready
    ? query
    : { ...query, period: "this-month" };
  const stats = useLeadSourceStats(applied);
  const reorder = useReorderSources(applied);
  const reactivate = useSetSourceActive();
  const [sheet, setSheet] = useState<{
    open: boolean;
    source: LeadSourceRow | null;
  }>({ open: false, source: null });
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const rows = stats.data ?? [];

  function move(from: number, to: number) {
    if (to < 0 || to >= rows.length || from === to) return;
    const next = [...rows];
    const [row] = next.splice(from, 1);
    if (!row) return;
    next.splice(to, 0, row);
    reorder.mutate(next, {
      onError: (error) => toast.error(describe(error).message),
    });
  }

  function dropOn(index: number) {
    const from = rows.findIndex((row) => row.id === dragged);
    setDragged(null);
    if (from >= 0) move(from, index);
  }

  function body() {
    if (stats.error && !stats.data) {
      return (
        <SectionError
          error={stats.error}
          onRetry={() => void stats.refetch()}
        />
      );
    }
    if (!stats.data) return <TableSkeleton label="Loading lead sources" />;
    if (rows.length === 0) {
      return (
        <EmptyState
          icon={Tags}
          title="No lead sources yet"
          action={
            <Button onClick={() => setSheet({ open: true, source: null })}>
              <Plus aria-hidden="true" />
              Add source
            </Button>
          }
        />
      );
    }
    return (
      <div
        className={cn(
          "overflow-x-auto rounded-lg border bg-card",
          stats.isPlaceholderData && "opacity-60",
        )}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">
                <span className="sr-only">Order</span>
              </TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">New clients</TableHead>
              <TableHead className="text-right">Won deals</TableHead>
              <TableHead className="text-right">Conversion</TableHead>
              <TableHead className="w-12">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, index) => (
              <TableRow
                key={row.id}
                draggable
                onDragStart={(event: DragEvent) => {
                  event.dataTransfer.effectAllowed = "move";
                  setDragged(row.id);
                }}
                onDragOver={(event: DragEvent) => {
                  if (dragged) event.preventDefault();
                }}
                onDrop={(event: DragEvent) => {
                  event.preventDefault();
                  dropOn(index);
                }}
                onDragEnd={() => setDragged(null)}
                className={cn(dragged === row.id && "opacity-50")}
              >
                <TableCell>
                  <div className="flex items-center gap-1">
                    <GripVertical
                      className="size-4 cursor-grab text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={`Move ${row.name} up`}
                      disabled={index === 0 || reorder.isPending}
                      onClick={() => move(index, index - 1)}
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      aria-label={`Move ${row.name} down`}
                      disabled={index === rows.length - 1 || reorder.isPending}
                      onClick={() => move(index, index + 1)}
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>
                  </div>
                </TableCell>
                <TableCell className="font-medium">{row.name}</TableCell>
                <TableCell>
                  <StatusBadge tone={row.isActive ? "success" : "neutral"}>
                    {row.isActive ? "Active" : "Inactive"}
                  </StatusBadge>
                </TableCell>
                <TableCell className={RIGHT}>
                  {formatCount(row.clients)}
                </TableCell>
                <TableCell className={RIGHT}>
                  {formatCount(row.wonDeals)}
                </TableCell>
                <TableCell className={RIGHT}>
                  {row.conversionRate === null
                    ? "—"
                    : formatPercent(row.conversionRate * 100)}
                </TableCell>
                <TableCell>
                  {!row.isSystem && (
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            aria-label={`Actions for ${row.name}`}
                          />
                        }
                      >
                        <Ellipsis aria-hidden="true" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        <DropdownMenuItem
                          onClick={() => setSheet({ open: true, source: row })}
                        >
                          Rename
                        </DropdownMenuItem>
                        {row.isActive ? (
                          <DropdownMenuItem
                            onClick={() =>
                              setConfirm({ kind: "deactivate", source: row })
                            }
                          >
                            Deactivate
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            onClick={() =>
                              reactivate.mutate(
                                { id: row.id, isActive: true },
                                {
                                  onSuccess: () =>
                                    toast.success(`${row.name} reactivated`),
                                },
                              )
                            }
                          >
                            Reactivate
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          variant="destructive"
                          disabled={row.totalClients > 0}
                          onClick={() =>
                            setConfirm({ kind: "delete", source: row })
                          }
                        >
                          {row.totalClients > 0 ? "Delete (in use)" : "Delete"}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Lead sources</h1>
          <p className="text-sm text-muted-foreground">
            Where clients come from. Drag rows, or use the arrows, to set the
            order agents see.
          </p>
        </div>
        <Button onClick={() => setSheet({ open: true, source: null })}>
          <Plus aria-hidden="true" />
          Add source
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <FilterSelect
          items={PERIODS}
          value={query.period}
          label="Period"
          className="w-40"
          onChange={(period) =>
            setQuery((current) => ({
              ...current,
              period: period as StatsPeriod,
            }))
          }
        />
        {query.period === "custom" && (
          <>
            <Input
              type="date"
              aria-label="From"
              className="w-40"
              value={query.from}
              onChange={(event) =>
                setQuery((current) => ({
                  ...current,
                  from: event.target.value,
                }))
              }
            />
            <Input
              type="date"
              aria-label="To"
              className="w-40"
              value={query.to}
              onChange={(event) =>
                setQuery((current) => ({ ...current, to: event.target.value }))
              }
            />
          </>
        )}
        <p className="text-xs text-muted-foreground">
          New clients and won deals in the period; conversion = won deals ÷ new
          clients.
        </p>
      </div>
      {body()}
      <NameSheet
        source={sheet.source}
        open={sheet.open}
        onOpenChange={(open) => setSheet((current) => ({ ...current, open }))}
      />
      {confirm && (
        <ConfirmDialog confirm={confirm} onClose={() => setConfirm(null)} />
      )}
    </div>
  );
}
