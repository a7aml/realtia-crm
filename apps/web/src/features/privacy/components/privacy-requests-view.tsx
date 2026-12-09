"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { ListPagination } from "@/components/list/list-pagination";
import { isPlainRowClick } from "@/components/list/row-click";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { StatusBadge } from "@/components/status-badge";
import { Field, FieldLabel } from "@/components/ui/field";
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
import { formatDate } from "@/lib/format";
import { usePrivacyRequests } from "../api";
import {
  KIND_LABELS,
  PRIVACY_BASE,
  type PrivacyFilters,
  type PrivacyKind,
  type PrivacyStatus,
  STATUS_META,
} from "../types";

const STATUS_ITEMS = [
  { value: "all", label: "All statuses" },
  ...(Object.keys(STATUS_META) as PrivacyStatus[]).map((status) => ({
    value: status,
    label: STATUS_META[status].label,
  })),
];
const KIND_ITEMS = [
  { value: "all", label: "All kinds" },
  ...(Object.keys(KIND_LABELS) as PrivacyKind[]).map((kind) => ({
    value: kind,
    label: KIND_LABELS[kind],
  })),
];

function Filter({
  id,
  label,
  items,
  value,
  onChange,
}: {
  id: string;
  label: string;
  items: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field className="w-full sm:w-48">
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

/** pdpa.md §7: every personal data request, open ones first. */
export function PrivacyRequestsView() {
  const router = useRouter();
  const [filters, setFilters] = useState<PrivacyFilters>({
    status: "all",
    kind: "all",
    page: 1,
  });
  const query = usePrivacyRequests(filters);

  let body: React.ReactNode;
  if (query.error && query.data === undefined) {
    body = (
      <SectionError error={query.error} onRetry={() => void query.refetch()} />
    );
  } else if (query.data === undefined) {
    body = <TableSkeleton label="Loading data requests" />;
  } else if (query.data.items.length === 0) {
    body = (
      <EmptyState
        icon={ShieldCheck}
        title="No data requests"
        description="Requests from the portal appear here. Record one for someone without a login from their client or owner page."
      />
    );
  } else {
    const data = query.data;
    body = (
      <div className="flex flex-col gap-4">
        <div className="rounded-lg border bg-card">
          <Table>
            <caption className="sr-only">
              Personal data requests, open ones first
            </caption>
            <TableHeader>
              <TableRow>
                <TableHead>Person</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Received</TableHead>
                <TableHead>Due</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((item) => (
                <TableRow
                  key={item.id}
                  className="cursor-pointer"
                  onClick={(event) => {
                    if (isPlainRowClick(event)) {
                      router.push(`${PRIVACY_BASE}/${item.id}`);
                    }
                  }}
                >
                  <TableCell className="font-medium">
                    <Link
                      href={`${PRIVACY_BASE}/${item.id}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {item.personName}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      {item.recordType === "CLIENT" ? "Client" : "Owner"}
                    </span>
                  </TableCell>
                  <TableCell>{KIND_LABELS[item.kind]}</TableCell>
                  <TableCell>
                    <StatusBadge tone={STATUS_META[item.status].tone}>
                      {STATUS_META[item.status].label}
                    </StatusBadge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDate(item.createdAt)}
                  </TableCell>
                  <TableCell>
                    {item.status === "PENDING" ? (
                      <span
                        className={
                          item.overdue
                            ? "font-medium text-destructive"
                            : "text-muted-foreground"
                        }
                      >
                        {formatDate(item.dueAt)}
                        {item.overdue && " · Overdue"}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <ListPagination
          page={data.page}
          pageSize={data.pageSize}
          total={data.total}
          onPage={(page) => setFilters({ ...filters, page })}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Data requests</h1>
        <p className="text-sm text-muted-foreground">
          Copies of personal data and erasure requests. PDPA asks for an answer
          within 30 days.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Filter
          id="privacy-status"
          label="Status"
          items={STATUS_ITEMS}
          value={filters.status}
          onChange={(status) =>
            setFilters({
              ...filters,
              status: status as PrivacyFilters["status"],
              page: 1,
            })
          }
        />
        <Filter
          id="privacy-kind"
          label="Kind"
          items={KIND_ITEMS}
          value={filters.kind}
          onChange={(kind) =>
            setFilters({
              ...filters,
              kind: kind as PrivacyFilters["kind"],
              page: 1,
            })
          }
        />
      </div>
      <div aria-live="polite">{body}</div>
    </div>
  );
}
