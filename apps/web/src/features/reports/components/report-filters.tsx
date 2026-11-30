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
import type { PeriodPreset } from "@/features/admin-dashboard/types";
import { useAgentOptions } from "@/features/agents/hooks/use-agents";
import type { DealTypeFilter, ReportFilters } from "../types";

const PERIODS: { value: PeriodPreset; label: string }[] = [
  { value: "this-month", label: "This month" },
  { value: "last-month", label: "Last month" },
  { value: "this-quarter", label: "This quarter" },
  { value: "this-year", label: "This year" },
  { value: "custom", label: "Custom range" },
];

const DEAL_TYPES: { value: DealTypeFilter; label: string }[] = [
  { value: "all", label: "Sale and rent" },
  { value: "SALE", label: "Sale" },
  { value: "RENT", label: "Rent" },
];

export const INITIAL_REPORT_FILTERS: ReportFilters = {
  period: "this-month",
  from: "",
  to: "",
  agentId: "all",
  dealType: "all",
};

/** A custom range the API accepts: both dates, start on or before end. */
export function isRangeComplete(filters: ReportFilters): boolean {
  if (filters.period !== "custom") return true;
  return filters.from !== "" && filters.to !== "" && filters.from <= filters.to;
}

interface SimpleSelectProps<T extends string> {
  id: string;
  label: string;
  className: string;
  items: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

function SimpleSelect<T extends string>({
  id,
  label,
  className,
  items,
  value,
  onChange,
}: SimpleSelectProps<T>) {
  return (
    <Field className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        items={items}
        value={value}
        onValueChange={(next) => onChange(String(next) as T)}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function AgentSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (agentId: string) => void;
}) {
  const agents = useAgentOptions();
  const items = [{ value: "all", label: "All agents" }, ...(agents.data ?? [])];
  return (
    <SimpleSelect
      id="report-agent"
      label="Agent"
      className="w-56"
      items={items}
      value={value}
      onChange={onChange}
    />
  );
}

interface ReportFiltersBarProps {
  value: ReportFilters;
  onChange: (filters: ReportFilters) => void;
  /** reports.md §2: only admins filter by agent. */
  showAgent: boolean;
}

/** Period, agent (admins) and deal type, in one row above the report. */
export function ReportFiltersBar({
  value,
  onChange,
  showAgent,
}: ReportFiltersBarProps) {
  const isCustom = value.period === "custom";
  const rangeInvalid =
    isCustom && value.from !== "" && value.to !== "" && value.from > value.to;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <SimpleSelect
          id="report-period"
          label="Period"
          className="w-44"
          items={PERIODS}
          value={value.period}
          onChange={(period) => onChange({ ...value, period })}
        />
        {isCustom && (
          <>
            <Field className="w-44">
              <FieldLabel htmlFor="report-from">From</FieldLabel>
              <Input
                id="report-from"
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
              <FieldLabel htmlFor="report-to">To</FieldLabel>
              <Input
                id="report-to"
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
        {showAgent && (
          <AgentSelect
            value={value.agentId}
            onChange={(agentId) => onChange({ ...value, agentId })}
          />
        )}
        <SimpleSelect
          id="report-deal-type"
          label="Deal type"
          className="w-40"
          items={DEAL_TYPES}
          value={value.dealType}
          onChange={(dealType) => onChange({ ...value, dealType })}
        />
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {rangeInvalid
          ? "The start date must be on or before the end date."
          : isCustom && !isRangeComplete(value)
            ? "Choose a start and end date to see the report."
            : "Dates are in Singapore time."}
      </p>
    </div>
  );
}
