"use client";

import { Files, Search, SearchX } from "lucide-react";
import { useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { ListPagination } from "@/components/list/list-pagination";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAgentOptions } from "@/features/agents/hooks/use-agents";
import { FilterSelect } from "@/features/clients/components/clients-toolbar";
import { useDebounced } from "@/hooks/use-debounced";
import { useDocumentList, useDocumentUploaders } from "../hooks/use-documents";
import {
  DOCUMENT_TYPE_LABELS,
  type DocumentListQuery,
  type DocumentsMode,
  RECORD_TYPE_LABELS,
} from "../types";
import { DocumentList } from "./document-list";

const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;

type Query = Required<
  Pick<
    DocumentListQuery,
    | "page"
    | "pageSize"
    | "search"
    | "type"
    | "recordType"
    | "agentId"
    | "uploadedById"
    | "from"
    | "to"
    | "deleted"
  >
>;

const INITIAL: Query = {
  page: 1,
  pageSize: PAGE_SIZE,
  search: "",
  type: "ALL",
  recordType: "ALL",
  agentId: "",
  uploadedById: "",
  from: "",
  to: "",
  deleted: false,
};

const TYPE_ITEMS = [
  { value: "ALL", label: "All types" },
  ...Object.entries(DOCUMENT_TYPE_LABELS).map(([value, label]) => ({
    value,
    label,
  })),
];
const RECORD_ITEMS = [
  { value: "ALL", label: "All records" },
  ...Object.entries(RECORD_TYPE_LABELS).map(([value, label]) => ({
    value,
    label: `${label}s`,
  })),
];

const COPY: Record<DocumentsMode, { description: string; empty: string }> = {
  agent: {
    description: "Files on your clients, owners, properties and deals.",
    empty: "Upload files from a client, owner, property or deal page.",
  },
  admin: {
    description: "Files on every record in the agency.",
    empty: "Documents appear here once they are uploaded to records.",
  },
};

/** Admins only: the agents list is an admin API. */
function AgentFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (agentId: string) => void;
}) {
  const agents = useAgentOptions();
  return (
    <FilterSelect
      items={[{ value: "ALL", label: "All agents" }, ...(agents.data ?? [])]}
      value={value || "ALL"}
      label="Filter by agent"
      className="w-48"
      onChange={(id) => onChange(id === "ALL" ? "" : id)}
    />
  );
}

/** The documents pages (documents.md §3): agent and admin. */
export function DocumentsView({ mode }: { mode: DocumentsMode }) {
  const [query, setQuery] = useState<Query>(INITIAL);
  const search = useDebounced(query.search, SEARCH_DELAY_MS);
  const list = useDocumentList({ ...query, search });
  const uploaders = useDocumentUploaders();
  const isAdmin = mode === "admin";

  const update = (changes: Partial<Query>) =>
    setQuery((current) => ({ ...current, ...changes, page: 1 }));
  const hasFilters =
    query.search.trim() !== "" ||
    query.type !== "ALL" ||
    query.recordType !== "ALL" ||
    query.agentId !== "" ||
    query.uploadedById !== "" ||
    query.from !== "" ||
    query.to !== "";

  function renderList() {
    if (list.error && !list.data) {
      return (
        <SectionError error={list.error} onRetry={() => void list.refetch()} />
      );
    }
    if (!list.data) return <TableSkeleton label="Loading documents" />;
    if (list.data.total === 0) {
      return hasFilters ? (
        <EmptyState
          icon={SearchX}
          title="No documents match these filters"
          description="Try fewer filters, or clear them all."
          action={
            <Button
              variant="outline"
              onClick={() =>
                setQuery((current) => ({
                  ...INITIAL,
                  deleted: current.deleted,
                }))
              }
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={Files}
          title={query.deleted ? "No deleted documents" : "No documents yet"}
          description={
            query.deleted
              ? "Deleted documents can be restored here for 30 days."
              : COPY[mode].empty
          }
        />
      );
    }
    return (
      <div className="flex flex-col gap-4">
        <DocumentList items={list.data.items} mode={mode} showRecord />
        <ListPagination
          page={list.data.page}
          pageSize={list.data.pageSize}
          total={list.data.total}
          onPage={(page) => setQuery((current) => ({ ...current, page }))}
        />
      </div>
    );
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Documents</h1>
        <p className="text-sm text-muted-foreground">
          {COPY[mode].description}
        </p>
      </div>
      {isAdmin && (
        <div className="flex gap-2" role="group" aria-label="Show">
          {[
            { value: false, label: "Current" },
            { value: true, label: "Deleted" },
          ].map((option) => (
            <Button
              key={option.label}
              variant={query.deleted === option.value ? "default" : "outline"}
              aria-pressed={query.deleted === option.value}
              onClick={() => update({ deleted: option.value })}
            >
              {option.label}
            </Button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query.search}
            onChange={(event) => update({ search: event.target.value })}
            placeholder="File name"
            aria-label="Search by file name"
            className="pl-9"
          />
        </div>
        <FilterSelect
          items={TYPE_ITEMS}
          value={query.type}
          label="Filter by type"
          className="w-40"
          onChange={(type) => update({ type: type as Query["type"] })}
        />
        <FilterSelect
          items={RECORD_ITEMS}
          value={query.recordType}
          label="Filter by record"
          className="w-40"
          onChange={(recordType) =>
            update({ recordType: recordType as Query["recordType"] })
          }
        />
        {isAdmin && (
          <AgentFilter
            value={query.agentId}
            onChange={(agentId) => update({ agentId })}
          />
        )}
        <FilterSelect
          items={[
            { value: "ALL", label: "Anyone" },
            ...(uploaders.data ?? []).map((user) => ({
              value: user.id,
              label: user.name,
            })),
          ]}
          value={query.uploadedById || "ALL"}
          label="Filter by who uploaded"
          className="w-44"
          onChange={(id) => update({ uploadedById: id === "ALL" ? "" : id })}
        />
      </div>
      <div
        className="flex flex-wrap items-end gap-3"
        role="group"
        aria-label="Upload date"
      >
        <Field className="w-40">
          <FieldLabel htmlFor="documents-from">Uploaded from</FieldLabel>
          <Input
            id="documents-from"
            type="date"
            value={query.from}
            max={query.to || undefined}
            onChange={(event) => update({ from: event.target.value })}
          />
        </Field>
        <Field className="w-40">
          <FieldLabel htmlFor="documents-to">To</FieldLabel>
          <Input
            id="documents-to"
            type="date"
            value={query.to}
            min={query.from || undefined}
            onChange={(event) => update({ to: event.target.value })}
          />
        </Field>
      </div>
      <div aria-live="polite" aria-busy={list.isFetching}>
        {renderList()}
      </div>
    </div>
  );
}
