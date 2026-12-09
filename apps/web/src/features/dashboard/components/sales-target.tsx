"use client";

import Link from "next/link";
import { CartesianGrid, Line, LineChart, XAxis } from "recharts";
import { SectionError } from "@/components/data-states";
import { CountUp } from "@/components/motion/count-up";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCount, formatMoney } from "@/lib/format";
import { useChartMotion } from "@/lib/use-chart-motion";
import { useSales } from "../hooks/use-dashboard-data";
import type { SalesSummary } from "../types";

const CHART_CONFIG = {
  volume: { label: "Won (S$M)", color: "var(--chart-1)" },
} satisfies ChartConfig;

function describeTrend(data: SalesSummary): string {
  const peak = data.monthly.reduce((best, month) =>
    month.volume > best.volume ? month : best,
  );
  const first = data.monthly[0]?.month ?? "";
  const last = data.monthly[data.monthly.length - 1]?.month ?? "";
  return peak.volume === 0
    ? `No deals won from ${first} to ${last}.`
    : `Value won per month from ${first} to ${last}, highest in ${peak.month} at S$${peak.volume}M.`;
}

function SalesBody({ data }: { data: SalesSummary }) {
  const chartMotion = useChartMotion();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <span className="text-2xl font-semibold tabular-nums">
          <CountUp value={formatMoney(data.closed)} />
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatCount(data.dealsWon)} {data.dealsWon === 1 ? "deal" : "deals"}{" "}
          won in {data.year}
        </span>
      </div>
      <Link
        href="/commissions"
        className="flex items-baseline justify-between gap-2 rounded-sm text-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="text-muted-foreground">Commission not paid yet</span>
        <span className="font-medium tabular-nums">
          {formatMoney(data.unpaidCommission.value)}
          <span className="text-xs font-normal text-muted-foreground">
            {" "}
            · {formatCount(data.unpaidCommission.count)}
          </span>
        </span>
      </Link>
      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground">
          Value won, last six months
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
              {...chartMotion}
            />
          </LineChart>
        </ChartContainer>
      </div>
    </div>
  );
}

/** Deals won this year (agent-dashboard.md §4: there is no sales target). */
export function SalesTarget() {
  const { data, error, refetch } = useSales();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sales this year</CardTitle>
      </CardHeader>
      <CardContent>
        {error ? (
          <SectionError error={error} onRetry={() => void refetch()} />
        ) : data ? (
          <SalesBody data={data} />
        ) : (
          <Skeleton className="h-40 w-full" aria-label="Loading sales" />
        )}
      </CardContent>
    </Card>
  );
}
