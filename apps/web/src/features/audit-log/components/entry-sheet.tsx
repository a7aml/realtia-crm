"use client";

import { cn } from "cn";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { actionLabel, entityLabel } from "../labels";
import type { AuditEntry } from "../types";
import { SourceBadge } from "./source-badge";

const STAMP = new Intl.DateTimeFormat("en-SG", {
  dateStyle: "medium",
  timeStyle: "medium",
});

const show = (value: unknown): string => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
};

/** Before and after, side by side; changed fields stand out (audit-log.md §4). */
function Changes({ entry }: { entry: AuditEntry }) {
  const before = entry.before ?? {};
  const after = entry.after ?? {};
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  if (fields.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No field values were recorded for this action.
      </p>
    );
  }
  return (
    <table className="w-full table-fixed text-sm">
      <caption className="sr-only">Values before and after the change</caption>
      <thead>
        <tr className="text-left text-muted-foreground">
          <th scope="col" className="w-1/3 py-2 pr-2 font-medium">
            Field
          </th>
          <th scope="col" className="py-2 pr-2 font-medium">
            Before
          </th>
          <th scope="col" className="py-2 font-medium">
            After
          </th>
        </tr>
      </thead>
      <tbody>
        {fields.map((field) => {
          const changed = show(before[field]) !== show(after[field]);
          return (
            <tr
              key={field}
              className={cn(
                "border-t align-top",
                changed && "bg-status-warning",
              )}
            >
              <th
                scope="row"
                className="py-2 pr-2 text-left font-medium break-words"
              >
                {field}
                {changed && <span className="sr-only"> (changed)</span>}
              </th>
              <td className="py-2 pr-2 break-words text-muted-foreground">
                {show(before[field])}
              </td>
              <td className={cn("py-2 break-words", changed && "font-medium")}>
                {show(after[field])}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function EntrySheet({
  entry,
  onClose,
}: {
  entry: AuditEntry | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={entry !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {entry && (
          <>
            <SheetHeader>
              <SheetTitle>{actionLabel(entry.action)}</SheetTitle>
              <SheetDescription>
                {STAMP.format(new Date(entry.createdAt))} ·{" "}
                {entry.actor ? entry.actor.name : "System"}
              </SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-6 px-4 pb-6">
              <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Record</dt>
                <dd className="break-words">
                  {entityLabel(entry.entityType)}
                  {entry.record?.name ? `: ${entry.record.name}` : ""}
                  {entry.record && !entry.record.exists ? " (deleted)" : ""}
                </dd>
                {entry.source === "AI_ASSISTANT" && (
                  <>
                    <dt className="text-muted-foreground">Source</dt>
                    <dd>
                      <SourceBadge source={entry.source} />
                    </dd>
                  </>
                )}
                <dt className="text-muted-foreground">Action code</dt>
                <dd className="font-mono text-xs break-all">{entry.action}</dd>
                <dt className="text-muted-foreground">IP address</dt>
                <dd>{entry.ipAddress ?? "—"}</dd>
                <dt className="text-muted-foreground">Request id</dt>
                <dd className="font-mono text-xs break-all">
                  {entry.requestId ?? "—"}
                </dd>
              </dl>
              <Changes entry={entry} />
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
