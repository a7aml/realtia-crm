"use client";

import { Download, ScrollText, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { EmptyState, SectionError } from "@/components/data-states";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { describeReportError } from "@/features/reports/error-messages";
import { formatLogTime } from "@/lib/format";
import {
  useAuditActors,
  useAuditLog,
  useExportAuditLog,
} from "../hooks/use-audit-log";
import { ACTION_LABELS, actionLabel, entityLabel, recordHref } from "../labels";
import {
  AUDIT_ENTITY_TYPES,
  AUDIT_SOURCES,
  type AuditEntry,
  type AuditFilters,
  type AuditPeriod,
} from "../types";
import { EntrySheet } from "./entry-sheet";
import { SourceBadge } from "./source-badge";

const PERIODS: { value: AuditPeriod; label: string }[] = [
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "this-quarter", label: "This quarter" },
  { value: "this-year", label: "This year" },
  { value: "all-time", label: "All time" },
  { value: "custom", label: "Custom range" },
];

const ENTITY_ITEMS = [
  { value: "all", label: "All records" },
  ...AUDIT_ENTITY_TYPES.map((type) => ({
    value: type,
    label: entityLabel(type),
  })),
];

const ACTION_ITEMS = [
  { value: "all", label: "All actions" },
  ...Object.entries(ACTION_LABELS)
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label)),
];

const SOURCE_ITEMS = [
  { value: "all", label: "All sources" },
  { value: "USER", label: "By user" },
  { value: "AI_ASSISTANT", label: "Via AI assistant" },
];

/** Filters from the URL, so a record's History link opens ready to read. */
function filtersFrom(params: URLSearchParams): AuditFilters {
  const period = params.get("period");
  return {
    period: PERIODS.some((item) => item.value === period)
      ? (period as AuditPeriod)
      : "this-month",
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
    actorId: params.get("actorId") ?? "all",
    entityType: params.get("entityType") ?? "all",
    action: params.get("action") ?? "all",
    source:
      AUDIT_SOURCES.find((item) => item === params.get("source")) ?? "all",
    entityId: params.get("entityId") ?? "",
    entityName: params.get("name") ?? "",
  };
}

const rangeReady = (filters: AuditFilters) =>
  filters.period !== "custom" ||
  (filters.from !== "" && filters.to !== "" && filters.from <= filters.to);

function FilterSelect({
  id,
  label,
  className,
  items,
  value,
  onChange,
}: {
  id: string;
  label: string;
  className: string;
  items: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        items={items}
        value={value}
        onValueChange={(next) => onChange(String(next))}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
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
  );
}

function FiltersBar({
  value,
  onChange,
}: {
  value: AuditFilters;
  onChange: (filters: AuditFilters) => void;
}) {
  const actors = useAuditActors();
  const actorItems = [
    { value: "all", label: "Everyone" },
    { value: "system", label: "System" },
    ...(actors.data ?? []).map((actor) => ({
      value: actor.id,
      label: `${actor.name} (${actor.role.toLowerCase()})`,
    })),
  ];
  const isCustom = value.period === "custom";
  return (
    <div className="flex flex-wrap items-end gap-3">
      <FilterSelect
        id="audit-period"
        label="Period"
        className="w-40"
        items={PERIODS}
        value={value.period}
        onChange={(period) =>
          onChange({ ...value, period: period as AuditPeriod })
        }
      />
      {isCustom && (
        <>
          <Field className="w-40">
            <FieldLabel htmlFor="audit-from">From</FieldLabel>
            <Input
              id="audit-from"
              type="date"
              value={value.from}
              max={value.to || undefined}
              onChange={(event) =>
                onChange({ ...value, from: event.target.value })
              }
            />
          </Field>
          <Field className="w-40">
            <FieldLabel htmlFor="audit-to">To</FieldLabel>
            <Input
              id="audit-to"
              type="date"
              value={value.to}
              min={value.from || undefined}
              onChange={(event) =>
                onChange({ ...value, to: event.target.value })
              }
            />
          </Field>
        </>
      )}
      <FilterSelect
        id="audit-actor"
        label="Actor"
        className="w-56"
        items={actorItems}
        value={value.actorId}
        onChange={(actorId) => onChange({ ...value, actorId })}
      />
      {!value.entityId && (
        <FilterSelect
          id="audit-entity"
          label="Record type"
          className="w-44"
          items={ENTITY_ITEMS}
          value={value.entityType}
          onChange={(entityType) => onChange({ ...value, entityType })}
        />
      )}
      <FilterSelect
        id="audit-action"
        label="Action"
        className="w-64"
        items={ACTION_ITEMS}
        value={value.action}
        onChange={(action) => onChange({ ...value, action })}
      />
      <FilterSelect
        id="audit-source"
        label="Source"
        className="w-44"
        items={SOURCE_ITEMS}
        value={value.source}
        onChange={(source) => onChange({ ...value, source })}
      />
    </div>
  );
}

function RecordCell({ entry }: { entry: AuditEntry }) {
  const href = recordHref(entry);
  const name = entry.record?.name;
  return (
    <div className="flex flex-col">
      <span className="text-xs text-muted-foreground">
        {entityLabel(entry.entityType)}
      </span>
      {name && href ? (
        <Link
          href={href}
          className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          onClick={(event) => event.stopPropagation()}
        >
          {name}
        </Link>
      ) : (
        <span>
          {/* No id: one-of-a-kind records (settings) or an unknown email. */}
          {name ?? (entry.entityId ? "Deleted record" : "")}
          {name && entry.record && !entry.record.exists ? " (deleted)" : ""}
        </span>
      )}
    </div>
  );
}

/** The audit trail for admins (docs/business/audit-log.md). */
export function AuditLogView() {
  const router = useRouter();
  const params = useSearchParams();
  const [filters, setFilters] = useState<AuditFilters>(() =>
    filtersFrom(params),
  );
  const [selected, setSelected] = useState<AuditEntry | null>(null);
  const enabled = rangeReady(filters);
  const log = useAuditLog(filters, enabled);
  const exportCsv = useExportAuditLog();
  const entries = log.data?.pages.flatMap((page) => page.items);

  const clearRecord = () => {
    setFilters({ ...filters, entityId: "", entityName: "", entityType: "all" });
    router.replace("/admin/audit-log");
  };
  const onExport = () =>
    exportCsv.mutate(filters, {
      onSuccess: () =>
        toast.success("Export started", {
          description: "It will be ready on the exports page in a moment.",
          action: {
            label: "View exports",
            onClick: () => router.push("/admin/exports"),
          },
        }),
      onError: (error) => toast.error(describeReportError(error).message),
    });

  let body: React.ReactNode;
  if (log.error && !entries) {
    body = (
      <SectionError error={log.error} onRetry={() => void log.refetch()} />
    );
  } else if (!entries) {
    body = <TableSkeleton label="Loading the audit log" />;
  } else if (entries.length === 0) {
    body = (
      <EmptyState
        icon={ScrollText}
        title="Nothing recorded for these filters"
        description="Try a longer period or clear a filter."
      />
    );
  } else {
    body = (
      <div className="flex flex-col gap-4">
        <div className="rounded-lg border bg-card">
          <Table>
            <caption className="sr-only">
              Audit log, newest first. Choose a row to see what changed.
            </caption>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Record</TableHead>
                <TableHead>IP address</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((entry) => (
                <TableRow
                  key={entry.id}
                  className="cursor-pointer"
                  onClick={() => setSelected(entry)}
                >
                  <TableCell className="text-muted-foreground tabular-nums">
                    {formatLogTime(entry.createdAt)}
                  </TableCell>
                  <TableCell>
                    {entry.actor ? (
                      <div className="flex flex-col">
                        <span>{entry.actor.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {entry.actor.role.charAt(0) +
                            entry.actor.role.slice(1).toLowerCase()}
                        </span>
                        <SourceBadge source={entry.source} />
                      </div>
                    ) : (
                      <span className="text-muted-foreground">System</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <button
                      type="button"
                      className="rounded-sm text-left font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelected(entry);
                      }}
                    >
                      {actionLabel(entry.action)}
                    </button>
                  </TableCell>
                  <TableCell>
                    <RecordCell entry={entry} />
                  </TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">
                    {entry.ipAddress ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {log.hasNextPage && (
          <div>
            <Button
              variant="outline"
              disabled={log.isFetchingNextPage}
              onClick={() => void log.fetchNextPage()}
            >
              {log.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Audit log</h1>
          <p className="text-sm text-muted-foreground">
            Who changed what, and when. Read only.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={onExport}
          disabled={!enabled || exportCsv.isPending}
        >
          <Download aria-hidden="true" />
          {exportCsv.isPending ? "Starting export…" : "Export CSV"}
        </Button>
      </div>
      {filters.entityId && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-4 py-3 text-sm">
          <span>
            History of{" "}
            <span className="font-medium">
              {entityLabel(filters.entityType)}
              {filters.entityName ? `: ${filters.entityName}` : ""}
            </span>
            {filters.entityType === "Deal" &&
              " (with its offers, contract and commission)"}
          </span>
          <Button variant="ghost" className="ml-auto" onClick={clearRecord}>
            <X aria-hidden="true" />
            Show all records
          </Button>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <FiltersBar value={filters} onChange={setFilters} />
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {enabled
            ? "Times are shown in your time zone."
            : "Choose a start and end date, in order."}
        </p>
      </div>
      <div aria-live="polite" aria-busy={log.isFetching}>
        {body}
      </div>
      <EntrySheet entry={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
