"use client";

import { CartesianGrid, Line, LineChart, XAxis } from "recharts";
import { SectionError } from "@/components/data-states";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney, formatPercent } from "@/lib/format";
import { useSalesTarget } from "../hooks/use-dashboard-data";
import type { SalesTarget as SalesTargetData } from "../types";

const CHART_CONFIG = {
  volume: { label: "Deal volume (S$M)", color: "var(--chart-1)" },
} satisfies ChartConfig;

function percentAchieved(data: SalesTargetData): number {
  return (Number(data.closed.amount) / Number(data.target.amount)) * 100;
}

function describeTrend(data: SalesTargetData): string {
  const peak = data.monthly.reduce((best, month) =>
    month.volume > best.volume ? month : best,
  );
  const first = data.monthly[0]?.month ?? "";
  const last = data.monthly[data.monthly.length - 1]?.month ?? "";
  return `Monthly deal volume from ${first} to ${last}, highest in ${peak.month} at S$${peak.volume}M.`;
}

function SalesTargetBody({ data }: { data: SalesTargetData }) {
  const achieved = percentAchieved(data);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Progress
          value={Math.min(achieved, 100)}
          aria-label={`${formatPercent(achieved)} of target`}
        />
        <div className="flex justify-between gap-2 text-xs text-muted-foreground tabular-nums">
          <span>Closed {formatMoney(data.closed)}</span>
          <span>Target {formatMoney(data.target)}</span>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground">
          Monthly deal volume
        </span>
        <ChartContainer
          config={CHART_CONFIG}
          className="aspect-auto h-28 w-full"
          role="img"
          aria-label={describeTrend(data)}
        >
          <LineChart
            data={data.monthly}
            margin={{ top: 8, right: 8, left: 8, bottom: 0 }}
          >
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              interval={0}
              padding={{ left: 16, right: 16 }}
            />
            <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
            <Line
              dataKey="volume"
              type="monotone"
              stroke="var(--color-volume)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ChartContainer>
      </div>
    </div>
  );
}

export function SalesTarget() {
  const { data, error, refetch } = useSalesTarget();
  const achieved = data ? percentAchieved(data) : 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          {data?.label ?? "Sales target"}
          {data && (
            <span className="text-sm font-normal text-primary tabular-nums">
              {formatPercent(achieved)} achieved
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {error ? (
          <SectionError error={error} onRetry={() => void refetch()} />
        ) : data ? (
          <SalesTargetBody data={data} />
        ) : (
          <Skeleton className="h-40 w-full" aria-label="Loading sales target" />
        )}
      </CardContent>
    </Card>
  );
}
