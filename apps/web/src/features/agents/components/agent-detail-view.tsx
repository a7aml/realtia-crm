"use client";

import { CountUp } from "@/components/motion/count-up";
import { Reveal } from "@/components/motion/reveal";
import { ArrowLeft, ArrowRightLeft, Pencil, UserX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AgentAssistantConversations } from "@/features/assistant/components/agent-assistant-conversations";
import { ApiError } from "@/lib/api-error";
import {
  formatCount,
  formatDate,
  formatMoney,
  formatRate,
  type Money,
} from "@/lib/format";
import { ACCOUNT_STATUS } from "@/lib/status-colors";
import { useAgent } from "../hooks/use-agents";
import { type AgentDetail, agentName } from "../types";
import { ReassignSheet } from "@/features/reassignment/components/reassign-sheet";
import { AgentActionsMenu } from "./agent-actions-menu";
import { AgentFormSheet } from "./agent-form-sheet";
import { HistoryLink } from "@/features/audit-log/components/history-link";

const BACK_HREF = "/admin/agents";

function BackLink() {
  return (
    <Button
      variant="ghost"
      className="-ml-3 w-fit"
      render={<Link href={BACK_HREF} />}
    >
      <ArrowLeft aria-hidden="true" />
      All agents
    </Button>
  );
}

interface StatProps {
  /** Position in the row, for the staggered reveal. */
  index: number;
  label: string;
  value: string;
  detail?: string;
}

function Stat({ index, label, value, detail }: StatProps) {
  return (
    <Reveal index={index} className="grid">
      <Card>
        <CardContent className="flex flex-col gap-2">
          <h2 className="text-sm text-muted-foreground">{label}</h2>
          <p className="text-2xl font-semibold tabular-nums">
            <CountUp value={value} />
          </p>
          {detail && (
            <p className="text-xs text-muted-foreground tabular-nums">
              {detail}
            </p>
          )}
        </CardContent>
      </Card>
    </Reveal>
  );
}

const deals = (count: number) =>
  `${formatCount(count)} ${count === 1 ? "deal" : "deals"}`;
const money = (value: Money) => formatMoney(value);

function AgentStats({ agent }: { agent: AgentDetail }) {
  const { stats } = agent;
  return (
    <section
      aria-label="Performance"
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"
    >
      <Stat
        index={0}
        label="Active clients"
        value={formatCount(stats.activeClients)}
      />
      <Stat
        index={1}
        label="Open deals"
        value={formatCount(stats.activeDeals)}
      />
      <Stat
        index={2}
        label="Won this month"
        value={money(stats.wonThisMonth.value)}
        detail={deals(stats.wonThisMonth.count)}
      />
      <Stat
        index={3}
        label="Won this year"
        value={money(stats.wonThisYear.value)}
        detail={deals(stats.wonThisYear.count)}
      />
      <Stat
        index={4}
        label="Pending commissions"
        value={money(stats.pendingCommissions.value)}
        detail={`${formatCount(stats.pendingCommissions.count)} awaiting payment`}
      />
    </section>
  );
}

function AgentProfile({ agent }: { agent: AgentDetail }) {
  const rows = [
    { label: "Email", value: agent.email },
    { label: "Phone", value: agent.phone ?? "—" },
    { label: "License number", value: agent.licenseNumber ?? "—" },
    {
      label: "Sale commission",
      value: agent.saleCommissionRate
        ? `${formatRate(agent.saleCommissionRate)} of the price`
        : "Agency default",
    },
    {
      label: "Rental commission",
      value: agent.rentalCommissionRate
        ? `${formatRate(agent.rentalCommissionRate)} of the monthly rent`
        : "Agency default",
    },
    { label: "Added", value: formatDate(agent.createdAt) },
    {
      label: "Last sign-in",
      value: agent.lastLoginAt ? formatDate(agent.lastLoginAt) : "Never",
    },
    {
      label: "Password",
      value: agent.mustChangePassword
        ? "Temporary: must be changed at next sign-in"
        : "Set by the agent",
    },
  ];
  return (
    <section
      aria-labelledby="profile-heading"
      className="flex min-w-0 flex-col gap-4"
    >
      <h2 id="profile-heading" className="text-lg font-semibold">
        Profile
      </h2>
      <div className="grid gap-x-12 xl:grid-cols-2">
        {[rows.slice(0, 4), rows.slice(4)].map((column, columnIndex) => (
          <dl key={columnIndex} className="flex flex-col">
            {column.map(({ label, value }, index) => (
              <div key={label}>
                {/* Stacked, the second column continues the first. */}
                {(index > 0 || columnIndex > 0) && (
                  <Separator className={index === 0 ? "xl:hidden" : ""} />
                )}
                <div className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-4">
                  <dt className="w-40 shrink-0 text-sm text-muted-foreground">
                    {label}
                  </dt>
                  <dd className="text-sm break-all">{value}</dd>
                </div>
              </div>
            ))}
          </dl>
        ))}
      </div>
    </section>
  );
}

function DetailSkeleton() {
  return (
    <div
      className="flex flex-col gap-8"
      aria-busy="true"
      aria-label="Loading agent"
    >
      <Skeleton className="h-8 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-28 w-full" />
        ))}
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

/** One agent: performance, profile and account actions (admin.md §3.4). */
export function AgentDetailView({ id }: { id: string }) {
  const router = useRouter();
  const agent = useAgent(id);
  const [editing, setEditing] = useState(false);
  const [reassigning, setReassigning] = useState(false);

  if (agent.error instanceof ApiError && agent.error.status === 404) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <EmptyState
          icon={UserX}
          title="Agent not found"
          description="This agent may have been deleted."
        />
      </div>
    );
  }
  if (agent.error) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <SectionError
          error={agent.error}
          onRetry={() => void agent.refetch()}
        />
      </div>
    );
  }
  if (!agent.data) return <DetailSkeleton />;

  const data = agent.data;
  const status = ACCOUNT_STATUS[data.status];
  return (
    <div className="flex w-full flex-col gap-8">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BackLink />
          <HistoryLink
            entityType="User"
            entityId={data.id}
            name={agentName(data)}
          />
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold">{agentName(data)}</h1>
              <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
            </div>
            <p className="text-sm text-muted-foreground">{data.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setReassigning(true)}>
              <ArrowRightLeft aria-hidden="true" />
              Reassign records
            </Button>
            <Button onClick={() => setEditing(true)}>
              <Pencil aria-hidden="true" />
              Edit agent
            </Button>
            <AgentActionsMenu
              agent={data}
              onDeleted={() => router.replace(BACK_HREF)}
            />
          </div>
        </div>
      </div>
      <Tabs defaultValue="overview" className="flex flex-col gap-6">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="assistant">Assistant conversations</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="flex flex-col gap-8">
          <AgentStats agent={data} />
          <AgentProfile agent={data} />
        </TabsContent>
        <TabsContent value="assistant">
          <AgentAssistantConversations agentId={data.id} />
        </TabsContent>
      </Tabs>
      <AgentFormSheet open={editing} onOpenChange={setEditing} agent={data} />
      <ReassignSheet
        open={reassigning}
        onOpenChange={setReassigning}
        request={{ mode: "ALL_FROM_AGENT", fromAgentId: data.id }}
        excludeAgentId={data.id}
        title={`Reassign ${agentName(data)}'s records`}
        description="Every client and owner of this agent moves, with their open deals, upcoming viewings, properties and open tasks."
      />
    </div>
  );
}
