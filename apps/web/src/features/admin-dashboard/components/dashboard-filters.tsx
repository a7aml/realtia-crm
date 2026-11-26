"use client";

import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAgentOptions } from "@/features/agents/hooks/use-agents";
import type { DashboardFilters, PeriodPreset } from "../types";

const PERIODS: { value: PeriodPreset; label: string }[] = [
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "this-quarter", label: "This quarter" },
  { value: "this-year", label: "This year" },
  { value: "custom", label: "Custom range" },
];

/** A custom range the API accepts: both dates, start on or before end. */
export function isRangeComplete(filters: DashboardFilters): boolean {
  if (filters.period !== "custom") return true;
  return filters.from !== "" && filters.to !== "" && filters.from <= filters.to;
}

interface DashboardFiltersProps {
  value: DashboardFilters;
  onChange: (filters: DashboardFilters) => void;
}

/** Period and agent, in one row above the figures (admin.md §4). */
export function DashboardFiltersBar({
  value,
  onChange,
}: DashboardFiltersProps) {
  const agents = useAgentOptions();
  const agentItems = [
    { value: "all", label: "All agents" },
    ...(agents.data ?? []),
  ];
  const isCustom = value.period === "custom";
  const rangeInvalid =
    isCustom && value.from !== "" && value.to !== "" && value.from > value.to;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <Field className="w-44">
          <FieldLabel htmlFor="dashboard-period">Period</FieldLabel>
          <Select
            items={PERIODS}
            value={value.period}
            onValueChange={(period) =>
              onChange({ ...value, period: period as PeriodPreset })
            }
          >
            <SelectTrigger id="dashboard-period" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIODS.map((period) => (
                <SelectItem key={period.value} value={period.value}>
                  {period.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {isCustom && (
          <>
            <Field className="w-44">
              <FieldLabel htmlFor="dashboard-from">From</FieldLabel>
              <Input
                id="dashboard-from"
                type="date"
                value={value.from}
                max={value.to || undefined}
                aria-invalid={rangeInvalid}
                onChange={(event) =>
                  onChange({ ...value, from: event.target.value })
                }
              />
            </Field>
            <Field className="w-44">
              <FieldLabel htmlFor="dashboard-to">To</FieldLabel>
              <Input
                id="dashboard-to"
                type="date"
                value={value.to}
                min={value.from || undefined}
                aria-invalid={rangeInvalid}
                onChange={(event) =>
                  onChange({ ...value, to: event.target.value })
                }
              />
            </Field>
          </>
        )}
        <Field className="w-56">
          <FieldLabel htmlFor="dashboard-agent">Agent</FieldLabel>
          <Select
            items={agentItems}
            value={value.agentId}
            onValueChange={(agentId) =>
              onChange({ ...value, agentId: String(agentId) })
            }
          >
            <SelectTrigger id="dashboard-agent" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {agentItems.map((agent) => (
                <SelectItem key={agent.value} value={agent.value}>
                  {agent.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {rangeInvalid
          ? "The start date must be on or before the end date."
          : isCustom && !isRangeComplete(value)
            ? "Choose a start and end date to see the figures."
            : "Dates are in Singapore time."}
      </p>
    </div>
  );
}
