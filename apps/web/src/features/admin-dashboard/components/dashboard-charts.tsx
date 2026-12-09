"use client";

import { m, useReducedMotion } from "motion/react";
import { DURATION, enter, staggerDelay } from "@/lib/motion";
import { useChartMotion } from "@/lib/use-chart-motion";
import { ChartColumn, Handshake } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { formatCount, formatMoney, type Money } from "@/lib/format";
import { DEAL_STAGE, TONE_DOT_CLASSES } from "@/lib/status-colors";
import { useDashboardSection } from "../hooks/use-admin-dashboard";
import type { DashboardFilters, PipelineByStage, RevenueTrend } from "../types";
import { DashboardSection } from "./dashboard-section";

interface SectionProps {
  filters: DashboardFilters;
  enabled: boolean;
}

/** Open deals per stage: bar length is the value, count beside it. */
function StageBars({ data }: { data: PipelineByStage }) {
  const reduced = useReducedMotion();
  const max = Math.max(
    ...data.stages.map((stage) => Number(stage.value.amount)),
    1,
  );
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {data.stages.map((stage, index) => {
          const meta = DEAL_STAGE[stage.stage];
          const width = (Number(stage.value.amount) / max) * 100;
          return (
            <li
              key={stage.stage}
              className="grid grid-cols-[7rem_1fr] items-center gap-3 sm:grid-cols-[8rem_1fr_9rem]"
            >
              <span className="flex items-center gap-2 text-sm">
                <span
                  className={`size-2 rounded-full ${TONE_DOT_CLASSES[meta.tone]}`}
                  aria-hidden="true"
                />
                {meta.label}
              </span>
              <div className="h-3 rounded-sm bg-muted" aria-hidden="true">
                {/* Grows from the left once, then glides to new values. */}
                <m.div
                  className="h-3 rounded-sm bg-primary"
                  initial={reduced ? false : { width: 0 }}
                  animate={{ width: `${width}%` }}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { ...enter(DURATION.slow), delay: staggerDelay(index) }
                  }
                />
              </div>
              <span className="col-start-2 text-sm text-muted-foreground tabular-nums sm:col-start-auto sm:text-right">
                {formatMoney(stage.value, { compact: true })} ·{" "}
                {formatCount(stage.count)}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted-foreground tabular-nums">
        Total {formatMoney(data.totalValue)} across{" "}
        {formatCount(data.totalCount)} open deals
      </p>
    </div>
  );
}

export function PipelineSection({ filters, enabled }: SectionProps) {
  const query = useDashboardSection("pipeline", filters, enabled);
  return (
    <DashboardSection
      title="Pipeline by stage"
      description="Open deals right now, by value"
      query={query}
      isEmpty={(data) => data.totalCount === 0}
      empty={{
        icon: Handshake,
        title: "No open deals",
        description: "Deals appear here once agents add them.",
      }}
    >
      {(data) => <StageBars data={data} />}
    </DashboardSection>
  );
}

const CHART_CONFIG = {
  revenue: { label: "Revenue", color: "var(--primary)" },
} satisfies ChartConfig;

const MONTH_LABEL = new Intl.DateTimeFormat("en-SG", {
  month: "short",
  timeZone: "UTC",
});
const MONTH_YEAR = new Intl.DateTimeFormat("en-SG", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function monthDate(key: string): Date {
  return new Date(`${key}-01T00:00:00Z`);
}

function describeTrend(data: RevenueTrend): string {
  const best = data.months.reduce((top, month) =>
    Number(month.value.amount) > Number(top.value.amount) ? month : top,
  );
  return `Revenue per month for the last 12 months. Highest in ${MONTH_YEAR.format(monthDate(best.month))} at ${formatMoney(best.value)}.`;
}

function TrendChart({ data }: { data: RevenueTrend }) {
  const chartMotion = useChartMotion();
  const currency = data.months[0]?.value.currency ?? "SGD";
  const rows = data.months.map((month) => ({
    month: month.month,
    revenue: Number(month.value.amount),
    deals: month.deals,
  }));
  const money = (amount: number, compact = false): string =>
    formatMoney({ amount: String(amount), currency } satisfies Money, {
      compact,
    });
  return (
    <ChartContainer
      config={CHART_CONFIG}
      className="aspect-auto h-64 w-full"
      role="img"
      aria-label={describeTrend(data)}
    >
      <BarChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="month"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          tickFormatter={(key: string) => MONTH_LABEL.format(monthDate(key))}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={64}
          tickFormatter={(value: number) => money(value, true)}
        />
        <ChartTooltip
          cursor={{ fill: "var(--muted)" }}
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => {
                const key = payload[0]?.payload?.month as string | undefined;
                return key ? MONTH_YEAR.format(monthDate(key)) : "";
              }}
              formatter={(value, _name, item) => (
                <div className="flex w-full justify-between gap-4 tabular-nums">
                  <span className="text-muted-foreground">
                    {formatCount(Number(item.payload?.deals ?? 0))} won
                  </span>
                  <span className="font-medium">{money(Number(value))}</span>
                </div>
              )}
            />
          }
        />
        <Bar
          dataKey="revenue"
          fill="var(--color-revenue)"
          radius={[4, 4, 0, 0]}
          maxBarSize={40}
          {...chartMotion}
        />
      </BarChart>
    </ChartContainer>
  );
}

export function RevenueTrendSection({ filters, enabled }: SectionProps) {
  const query = useDashboardSection("revenueTrend", filters, enabled);
  return (
    <DashboardSection
      title="Revenue trend"
      description="Won deals per month, last 12 months"
      query={query}
      skeletonClassName="h-64"
      isEmpty={(data) => data.months.every((month) => month.deals === 0)}
      empty={{
        icon: ChartColumn,
        title: "No revenue in the last 12 months",
        description: "Won deals will show here by month.",
      }}
    >
      {(data) => <TrendChart data={data} />}
    </DashboardSection>
  );
}
