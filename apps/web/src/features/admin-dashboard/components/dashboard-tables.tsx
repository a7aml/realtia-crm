"use client";

import { Megaphone, Trophy, Wallet } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCount, formatMoney } from "@/lib/format";
import { COMMISSION_STATUS } from "@/lib/status-colors";
import { useDashboardSection } from "../hooks/use-admin-dashboard";
import type { DashboardFilters } from "../types";
import { DashboardSection } from "./dashboard-section";

interface SectionProps {
  filters: DashboardFilters;
  enabled: boolean;
}

const NUM = "text-right tabular-nums";
const percent = (rate: number | null) =>
  rate === null ? "—" : `${Math.round(rate * 100)}%`;

export function TopAgentsSection({ filters, enabled }: SectionProps) {
  const query = useDashboardSection("topAgents", filters, enabled);
  return (
    <DashboardSection
      title="Top agents"
      description="By won value in the period"
      query={query}
      isEmpty={(data) => data.agents.length === 0}
      empty={{
        icon: Trophy,
        title: "No deals won in this period",
        description: "Try a longer period.",
      }}
    >
      {(data) => (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Agent</TableHead>
              <TableHead className={NUM}>Won</TableHead>
              <TableHead className={NUM}>Value</TableHead>
              <TableHead className={NUM}>Win rate</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.agents.map((agent) => (
              <TableRow key={agent.id}>
                <TableCell>
                  <Link
                    href={`/admin/agents/${agent.id}`}
                    className="rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {agent.name}
                  </Link>
                </TableCell>
                <TableCell className={NUM}>
                  {formatCount(agent.dealsWon)}
                </TableCell>
                <TableCell className={NUM}>
                  {formatMoney(agent.value)}
                </TableCell>
                <TableCell className={NUM}>{percent(agent.winRate)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </DashboardSection>
  );
}

export function LeadSourcesSection({ filters, enabled }: SectionProps) {
  const query = useDashboardSection("leadSources", filters, enabled);
  return (
    <DashboardSection
      title="Lead sources"
      description="New clients and won deals in the period"
      query={query}
      isEmpty={(data) =>
        data.sources.every((row) => row.clients === 0 && row.wonDeals === 0)
      }
      empty={{
        icon: Megaphone,
        title: "No new clients or won deals in this period",
      }}
    >
      {(data) => (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Source</TableHead>
              <TableHead className={NUM}>New clients</TableHead>
              <TableHead className={NUM}>Won deals</TableHead>
              <TableHead className={NUM}>Won value</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.sources.map((source) => (
              <TableRow key={source.id ?? "none"}>
                <TableCell>{source.name}</TableCell>
                <TableCell className={NUM}>
                  {formatCount(source.clients)}
                </TableCell>
                <TableCell className={NUM}>
                  {formatCount(source.wonDeals)}
                </TableCell>
                <TableCell className={NUM}>
                  {formatMoney(source.wonValue)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </DashboardSection>
  );
}

export function CommissionsSection({ filters, enabled }: SectionProps) {
  const query = useDashboardSection("commissions", filters, enabled);
  return (
    <DashboardSection
      title="Commissions"
      description="Raised in the period, by status"
      query={query}
      skeletonClassName="h-32"
      isEmpty={(data) => data.totals.every((row) => row.count === 0)}
      empty={{ icon: Wallet, title: "No commissions in this period" }}
    >
      {(data) => (
        <ul className="flex flex-col divide-y">
          {data.totals.map((row) => {
            const status = COMMISSION_STATUS[row.status];
            return (
              <li
                key={row.status}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <span className="flex items-center gap-3">
                  <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {formatCount(row.count)}
                  </span>
                </span>
                <span className="text-sm font-medium tabular-nums">
                  {formatMoney(row.value)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardSection>
  );
}
