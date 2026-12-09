"use client";

import { CountUp } from "@/components/motion/count-up";
import { Reveal } from "@/components/motion/reveal";
import { useChartMotion } from "@/lib/use-chart-motion";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { LOST_REASON_LABELS, type LostReason } from "@/features/deals/types";
import { formatCount, formatMoney, type Money } from "@/lib/format";
import { DEAL_STAGE, type DealStage } from "@/lib/status-colors";
import type {
  CommissionsSummary,
  ListingsSummary,
  PipelineCharts,
  PipelineSummary,
  ReportResult,
  SalesCharts,
  SalesSummary,
  ViewingsCharts,
  ViewingsSummary,
} from "../types";

const percent = (rate: number | null) =>
  rate === null ? "—" : `${Math.round(rate * 100)}%`;

interface Tile {
  label: string;
  value: string;
  detail?: string;
}

function Tiles({ tiles }: { tiles: Tile[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((tile, index) => (
        <Reveal key={tile.label} index={index} className="grid">
          <Card>
            <CardContent className="flex flex-col gap-2">
              <h2 className="text-sm text-muted-foreground">{tile.label}</h2>
              <p className="text-2xl font-semibold tabular-nums">
                <CountUp value={tile.value} />
              </p>
              {tile.detail && (
                <p className="text-xs text-muted-foreground tabular-nums">
                  {tile.detail}
                </p>
              )}
            </CardContent>
          </Card>
        </Reveal>
      ))}
    </div>
  );
}

function ChartCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** Horizontal bars with the value written beside each (no color-only reading). */
function LabelledBars({
  rows,
  empty,
}: {
  rows: { key: string; label: string; size: number; text: string }[];
  empty: string;
}) {
  if (rows.every((row) => row.size === 0)) {
    return <p className="py-6 text-sm text-muted-foreground">{empty}</p>;
  }
  const max = Math.max(...rows.map((row) => row.size), 1);
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => (
        <li
          key={row.key}
          className="grid grid-cols-[8rem_1fr] items-center gap-3 sm:grid-cols-[10rem_1fr_9rem]"
        >
          <span className="truncate text-sm">{row.label}</span>
          <div className="h-3 rounded-sm bg-muted" aria-hidden="true">
            <div
              className="h-3 rounded-sm bg-primary"
              style={{ width: `${(row.size / max) * 100}%` }}
            />
          </div>
          <span className="col-start-2 text-sm text-muted-foreground tabular-nums sm:col-start-auto sm:text-right">
            {row.text}
          </span>
        </li>
      ))}
    </ul>
  );
}

const MONTH_LABEL = new Intl.DateTimeFormat("en-SG", {
  month: "short",
  timeZone: "UTC",
});
const MONTH_YEAR = new Intl.DateTimeFormat("en-SG", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const monthDate = (key: string) => new Date(`${key}-01T00:00:00Z`);

// Blue and amber: validated apart for color-blind readers; a legend names both.
const SALES_CONFIG = {
  sale: { label: "Sale", color: "var(--chart-3)" },
  rent: { label: "Rent", color: "var(--chart-4)" },
} satisfies ChartConfig;

function SalesChart({
  data,
  currency,
}: {
  data: SalesCharts;
  currency: string;
}) {
  const chartMotion = useChartMotion();
  const money = (amount: number, compact = false) =>
    formatMoney({ amount: String(amount), currency } satisfies Money, {
      compact,
    });
  const total = data.monthly.reduce((sum, row) => sum + row.sale + row.rent, 0);
  return (
    <ChartContainer
      config={SALES_CONFIG}
      className="aspect-auto h-64 w-full"
      role="img"
      aria-label={`Revenue by month, sale and rent. ${money(total)} in the period.`}
    >
      <BarChart
        data={data.monthly}
        margin={{ top: 8, right: 8, left: 8, bottom: 0 }}
      >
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
              formatter={(value, name) => (
                <div className="flex w-full justify-between gap-4 tabular-nums">
                  <span className="text-muted-foreground">
                    {name === "sale" ? "Sale" : "Rent"}
                  </span>
                  <span className="font-medium">{money(Number(value))}</span>
                </div>
              )}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar
          dataKey="sale"
          stackId="revenue"
          fill="var(--color-sale)"
          stroke="var(--card)"
          strokeWidth={2}
          maxBarSize={40}
          {...chartMotion}
        />
        <Bar
          dataKey="rent"
          stackId="revenue"
          fill="var(--color-rent)"
          stroke="var(--card)"
          strokeWidth={2}
          radius={[4, 4, 0, 0]}
          maxBarSize={40}
          {...chartMotion}
        />
      </BarChart>
    </ChartContainer>
  );
}

const COUNT_CONFIG = {
  count: { label: "Viewings", color: "var(--chart-3)" },
} satisfies ChartConfig;

function CountChart({
  rows,
  dataKey,
  label,
  format,
}: {
  rows: { count: number }[];
  dataKey: string;
  label: string;
  format: (value: string | number) => string;
}) {
  const chartMotion = useChartMotion();
  const busiest = rows.reduce(
    (top, row) => (row.count > top.count ? row : top),
    rows[0] ?? { count: 0 },
  ) as Record<string, string | number>;
  return (
    <ChartContainer
      config={COUNT_CONFIG}
      className="aspect-auto h-56 w-full"
      role="img"
      aria-label={`${label}. Busiest: ${format(busiest[dataKey] ?? "")}.`}
    >
      <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey={dataKey}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          tickFormatter={format}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={32}
          allowDecimals={false}
        />
        <ChartTooltip
          cursor={{ fill: "var(--muted)" }}
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) =>
                format(
                  (payload[0]?.payload as Record<string, string | number>)?.[
                    dataKey
                  ] ?? "",
                )
              }
            />
          }
        />
        <Bar
          dataKey="count"
          fill="var(--color-count)"
          radius={[4, 4, 0, 0]}
          maxBarSize={32}
          {...chartMotion}
        />
      </BarChart>
    </ChartContainer>
  );
}

const hourLabel = (value: string | number) =>
  `${String(value).padStart(2, "0")}:00`;

type AnyResult = ReportResult<unknown, unknown>;

/** Summary tiles and charts above a report's table (reports.md §3). */
export function ReportTop({ result }: { result: AnyResult }) {
  const rows = result.table.rows;
  const currency = String(rows[0]?.currency ?? "SGD");
  const money = (amount: string | number) =>
    formatMoney({ amount: String(amount), currency });

  switch (result.report) {
    case "sales": {
      const summary = result.summary as SalesSummary;
      return (
        <>
          <Tiles
            tiles={[
              { label: "Deals won", value: formatCount(summary.wonDeals) },
              { label: "Revenue", value: formatMoney(summary.revenue) },
              {
                label: "Average deal value",
                value: summary.averageValue
                  ? formatMoney(summary.averageValue)
                  : "—",
              },
              {
                label: "Sale / rent",
                value: `${formatCount(summary.sale.count)} / ${formatCount(summary.rent.count)}`,
                detail: `${formatMoney(summary.sale.value, { compact: true })} sale · ${formatMoney(summary.rent.value, { compact: true })} rent`,
              },
            ]}
          />
          <ChartCard title="Revenue by month">
            <SalesChart
              data={result.charts as SalesCharts}
              currency={summary.revenue.currency}
            />
          </ChartCard>
        </>
      );
    }
    case "pipeline": {
      const summary = result.summary as PipelineSummary;
      const charts = result.charts as PipelineCharts;
      const stageMoney = (value: number) =>
        formatMoney(
          { amount: String(value), currency: summary.openValue.currency },
          { compact: true },
        );
      return (
        <>
          <Tiles
            tiles={[
              {
                label: "Open deals",
                value: formatCount(summary.openDeals),
                detail: formatMoney(summary.openValue),
              },
              {
                label: "Stuck deals",
                value: formatCount(summary.stuckDeals),
                detail: `No stage change for ${summary.stuckThresholdDays}+ days`,
              },
              { label: "Stuck value", value: formatMoney(summary.stuckValue) },
              {
                label: "Lost in the period",
                value: formatCount(summary.lostDeals),
              },
            ]}
          />
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <ChartCard title="Open deals by stage">
              <LabelledBars
                empty="No open deals."
                rows={charts.stages.map((stage) => ({
                  key: stage.stage,
                  label:
                    DEAL_STAGE[stage.stage as DealStage]?.label ?? stage.stage,
                  size: stage.value,
                  text: `${stageMoney(stage.value)} · ${formatCount(stage.count)}`,
                }))}
              />
            </ChartCard>
            <ChartCard title="Lost deals by reason">
              <LabelledBars
                empty="No deals lost in this period."
                rows={charts.lostByReason.map((row) => ({
                  key: row.reason,
                  label:
                    LOST_REASON_LABELS[row.reason as LostReason] ?? row.reason,
                  size: row.count,
                  text: formatCount(row.count),
                }))}
              />
            </ChartCard>
          </div>
        </>
      );
    }
    case "agents":
      return (
        <ChartCard title="Revenue by agent">
          <LabelledBars
            empty="No deals won in this period."
            rows={rows.map((row) => ({
              key: String(row.id),
              label: String(row.agentName),
              size: Number(row.revenue ?? 0),
              text: `${money(row.revenue ?? 0)} · ${percent(row.winRate === null ? null : Number(row.winRate))} win`,
            }))}
          />
        </ChartCard>
      );
    case "lead-sources":
      return (
        <ChartCard title="New clients by source">
          <LabelledBars
            empty="No new clients in this period."
            rows={rows.map((row) => ({
              key: String(row.id),
              label: String(row.name),
              size: Number(row.newClients ?? 0),
              text: `${formatCount(Number(row.newClients ?? 0))} · ${percent(row.conversionRate === null ? null : Number(row.conversionRate))} won`,
            }))}
          />
        </ChartCard>
      );
    case "listings": {
      const summary = result.summary as ListingsSummary;
      return (
        <Tiles
          tiles={[
            { label: "Live listings", value: formatCount(summary.listings) },
            {
              label: "Average days on market",
              value:
                summary.averageDaysOnMarket === null
                  ? "—"
                  : String(summary.averageDaysOnMarket),
            },
            {
              label: "Need attention",
              value: formatCount(summary.flagged),
              detail: "5 or more viewings and no offer",
            },
          ]}
        />
      );
    }
    case "viewings": {
      const summary = result.summary as ViewingsSummary;
      const charts = result.charts as ViewingsCharts;
      return (
        <>
          <Tiles
            tiles={[
              {
                label: "Viewings",
                value: formatCount(summary.total),
                detail: `${formatCount(summary.completed)} completed · ${formatCount(summary.cancelled)} cancelled`,
              },
              {
                label: "No-show rate",
                value: percent(summary.noShowRate),
                detail: `${formatCount(summary.noShow)} no-shows`,
              },
              {
                label: "Average rating",
                value:
                  summary.averageRating === null
                    ? "—"
                    : `${summary.averageRating.toFixed(1)} / 5`,
              },
              {
                label: "Upcoming",
                value: formatCount(summary.requested + summary.confirmed),
                detail: `${formatCount(summary.confirmed)} confirmed`,
              },
            ]}
          />
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <ChartCard title="By weekday">
              <CountChart
                rows={charts.byWeekday}
                dataKey="day"
                label="Viewings by weekday"
                format={String}
              />
            </ChartCard>
            <ChartCard title="By hour (Singapore time)">
              <CountChart
                rows={charts.byHour.filter(
                  (row) => row.hour >= 7 && row.hour <= 21,
                )}
                dataKey="hour"
                label="Viewings by hour"
                format={hourLabel}
              />
            </ChartCard>
          </div>
        </>
      );
    }
    case "commissions": {
      const summary = result.summary as CommissionsSummary;
      const tile = (
        label: string,
        value: { count: number; amount: Money },
      ) => ({
        label,
        value: formatMoney(value.amount),
        detail: `${formatCount(value.count)} commissions`,
      });
      return (
        <Tiles
          tiles={[
            tile("Pending", summary.pending),
            tile("Approved", summary.approved),
            tile("Paid", summary.paid),
            tile("Paid in the period", summary.paidInPeriod),
          ]}
        />
      );
    }
  }
}
