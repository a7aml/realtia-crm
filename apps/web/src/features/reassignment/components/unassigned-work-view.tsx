"use client";

import { CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCount } from "@/lib/format";
import type { UnassignedAgent } from "../api/reassignment-api";
import { useUnassignedWork } from "../hooks/use-reassignment";
import { ReassignSheet } from "./reassign-sheet";

const RIGHT = "text-right tabular-nums";
const name = (agent: UnassignedAgent) => `${agent.firstName} ${agent.lastName}`;

/**
 * Suspended agents who still own open records (reassignment.md §4), each
 * with "Reassign" opening "move all" for that agent.
 */
export function UnassignedWorkView() {
  const work = useUnassignedWork();
  const [agent, setAgent] = useState<UnassignedAgent | null>(null);

  function body() {
    if (work.error && !work.data) {
      return (
        <SectionError error={work.error} onRetry={() => void work.refetch()} />
      );
    }
    if (!work.data) return <TableSkeleton label="Loading unassigned work" />;
    if (work.data.length === 0) {
      return (
        <EmptyState
          icon={CheckCircle2}
          title="No unassigned work"
          description="No suspended agent still owns open clients, owners, properties or deals."
        />
      );
    }
    return (
      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Suspended agent</TableHead>
              <TableHead className="text-right">Open clients</TableHead>
              <TableHead className="text-right">Owners</TableHead>
              <TableHead className="text-right">Properties</TableHead>
              <TableHead className="text-right">Open deals</TableHead>
              <TableHead className="w-32">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {work.data.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <Link
                    href={`/admin/agents/${row.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {name(row)}
                  </Link>
                </TableCell>
                <TableCell className={RIGHT}>
                  {formatCount(row.clients)}
                </TableCell>
                <TableCell className={RIGHT}>
                  {formatCount(row.owners)}
                </TableCell>
                <TableCell className={RIGHT}>
                  {formatCount(row.properties)}
                </TableCell>
                <TableCell className={RIGHT}>
                  {formatCount(row.openDeals)}
                </TableCell>
                <TableCell>
                  <Button variant="outline" onClick={() => setAgent(row)}>
                    Reassign
                  </Button>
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
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Unassigned work</h1>
        <p className="text-sm text-muted-foreground">
          Suspended agents who still own open records. Move their work to an
          active agent.
        </p>
      </div>
      {body()}
      {agent && (
        <ReassignSheet
          open
          onOpenChange={(open) => !open && setAgent(null)}
          request={{ mode: "ALL_FROM_AGENT", fromAgentId: agent.id }}
          excludeAgentId={agent.id}
          title={`Reassign ${name(agent)}'s records`}
          description="Every client and owner of this agent moves, with their open deals, upcoming viewings, properties and open tasks."
        />
      )}
    </div>
  );
}

/** The admin dashboard warning (reassignment.md §4); nothing when none. */
export function UnassignedWorkBadge() {
  const work = useUnassignedWork();
  const agents = work.data ?? [];
  if (agents.length === 0) return null;
  const records = agents.reduce(
    (sum, row) =>
      sum + row.clients + row.owners + row.properties + row.openDeals,
    0,
  );
  return (
    <Link
      href="/admin/unassigned-work"
      role="status"
      className="flex flex-wrap items-center gap-2 rounded-lg bg-status-warning px-4 py-3 text-sm text-status-warning-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="font-medium">
        {agents.length === 1
          ? "1 suspended agent still owns"
          : `${agents.length} suspended agents still own`}{" "}
        {formatCount(records)} open record{records === 1 ? "" : "s"}.
      </span>
      <span>Reassign their work</span>
    </Link>
  );
}
