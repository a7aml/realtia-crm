"use client";

import { History } from "lucide-react";
import Link from "next/link";
import { formatLogTime } from "@/lib/format";
import { useRecentAdminActivity } from "../hooks/use-admin-dashboard";
import type { RecentActivity as RecentActivityData } from "../types";
import { DashboardSection } from "./dashboard-section";

type Item = RecentActivityData["items"][number];

const VERBS: Record<string, string> = {
  "agent.created": "created the agent",
  "agent.updated": "updated",
  "agent.password_reset": "reset the password of",
  "agent.suspended": "suspended",
  "agent.reactivated": "reactivated",
  "agent.deleted": "deleted the agent",
};

function Subject({ item }: { item: Item }) {
  const name = item.entityName ?? "an agent";
  // A deleted agent has no page to open.
  if (item.action === "agent.deleted" || item.entityType !== "User") {
    return <span className="font-medium">{name}</span>;
  }
  return (
    <Link
      href={`/admin/agents/${item.entityId}`}
      className="rounded-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {name}
    </Link>
  );
}

/** The last 10 admin actions from the audit log (not filtered by period). */
export function RecentActivitySection() {
  const query = useRecentAdminActivity();
  return (
    <DashboardSection
      title="Recent admin activity"
      description="Latest changes to agent accounts"
      query={query}
      isEmpty={(data) => data.items.length === 0}
      empty={{
        icon: History,
        title: "No admin activity yet",
        description: "Changes to agent accounts are listed here.",
      }}
    >
      {(data) => (
        <ol className="flex flex-col divide-y">
          {data.items.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
            >
              <p className="text-sm">
                <span className="font-medium">
                  {item.actorName ?? "System"}
                </span>{" "}
                {VERBS[item.action] ?? item.action} <Subject item={item} />
              </p>
              <time
                dateTime={item.occurredAt}
                className="shrink-0 text-xs text-muted-foreground tabular-nums"
              >
                {formatLogTime(item.occurredAt)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </DashboardSection>
  );
}
