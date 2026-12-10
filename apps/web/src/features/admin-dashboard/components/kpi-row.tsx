"use client";

import type { LucideIcon } from "lucide-react";
import { CountUp } from "@/components/motion/count-up";
import { Reveal } from "@/components/motion/reveal";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Banknote,
  Handshake,
  Target,
  UserPlus,
  Users,
} from "lucide-react";
import { cn } from "cn";
import { SectionError } from "@/components/data-states";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCount, formatMoney } from "@/lib/format";
import { useDashboardSection } from "../hooks/use-admin-dashboard";
import type { DashboardFilters, DashboardKpis } from "../types";

interface Change {
  text: string;
  direction: "up" | "down" | "flat";
}

const CHANGE_STYLE = {
  up: { icon: ArrowUp, className: "text-status-success-foreground" },
  down: { icon: ArrowDown, className: "text-status-danger-foreground" },
  flat: { icon: ArrowRight, className: "text-muted-foreground" },
} as const;

const PERCENT = new Intl.NumberFormat("en-SG", { maximumFractionDigits: 1 });

function direction(value: number): Change["direction"] {
  return value > 0 ? "up" : value < 0 ? "down" : "flat";
}

/** "+12.5% vs previous period", or null when there is nothing to compare. */
function percentChange(value: number | null): Change | null {
  if (value === null) return null;
  const sign = value > 0 ? "+" : "";
  return {
    text: `${sign}${PERCENT.format(value)}% vs previous`,
    direction: direction(value),
  };
}

function pointsChange(value: number | null): Change | null {
  if (value === null) return null;
  const sign = value > 0 ? "+" : "";
  return {
    text: `${sign}${PERCENT.format(value)} pts vs previous`,
    direction: direction(value),
  };
}

interface KpiCardProps {
  label: string;
  icon: LucideIcon;
  value: string;
  detail: string;
  change: Change | null;
}

function KpiCard({ label, icon: Icon, value, detail, change }: KpiCardProps) {
  const style = change ? CHANGE_STYLE[change.direction] : null;
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm text-muted-foreground">{label}</h2>
          <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
        </div>
        <p className="text-2xl font-semibold tabular-nums">
          <CountUp value={value} />
        </p>
        <div className="flex flex-col gap-1 text-xs">
          <span className="text-muted-foreground tabular-nums">{detail}</span>
          {change && style && (
            <span
              className={cn(
                "inline-flex items-center gap-1 font-medium",
                style.className,
              )}
            >
              <style.icon className="size-3" aria-hidden="true" />
              {change.text}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function buildCards(kpis: DashboardKpis): KpiCardProps[] {
  const { revenue, pipeline, winRate, activeAgents, newClients } = kpis;
  const closed = winRate.won + winRate.lost;
  return [
    {
      label: "Revenue",
      icon: Banknote,
      value: formatMoney(revenue.total),
      detail: `Sales ${formatMoney(revenue.sale, { compact: true })} · Rentals ${formatMoney(revenue.rent, { compact: true })}`,
      change: percentChange(revenue.changePercent),
    },
    {
      label: "Pipeline value",
      icon: Handshake,
      value: formatMoney(pipeline.value),
      detail: `${formatCount(pipeline.count)} open deals right now`,
      change: null,
    },
    {
      label: "Win rate",
      icon: Target,
      value:
        winRate.rate === null ? "—" : `${PERCENT.format(winRate.rate * 100)}%`,
      detail:
        closed === 0
          ? "No deals closed in this period"
          : `${formatCount(winRate.won)} won · ${formatCount(winRate.lost)} lost`,
      change: pointsChange(winRate.changePoints),
    },
    {
      label: "Active agents",
      icon: Users,
      value: formatCount(activeAgents.count),
      detail: "Accounts that can sign in",
      change: null,
    },
    {
      label: "New clients",
      icon: UserPlus,
      value: formatCount(newClients.count),
      detail: `${formatCount(newClients.previousCount)} in the previous period`,
      change: percentChange(newClients.changePercent),
    },
  ];
}

const GRID = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5";

/** The headline figures for the chosen period and agent. */
export function KpiRow({
  filters,
  enabled,
}: {
  filters: DashboardFilters;
  enabled: boolean;
}) {
  const kpis = useDashboardSection("kpis", filters, enabled);
  if (kpis.error && !kpis.data) {
    return (
      <SectionError error={kpis.error} onRetry={() => void kpis.refetch()} />
    );
  }
  if (!kpis.data) {
    return (
      <div className={GRID} aria-busy="true" aria-label="Loading figures">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-32 w-full" />
        ))}
      </div>
    );
  }
  return (
    <section aria-label="Key figures" className={GRID}>
      {buildCards(kpis.data).map((card, index) => (
        <Reveal key={card.label} index={index} className="grid">
          <KpiCard {...card} />
        </Reveal>
      ))}
    </section>
  );
}
