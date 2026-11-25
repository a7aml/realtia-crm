"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { DashboardPeriod } from "../types";

const PERIODS: { value: DashboardPeriod; label: string }[] = [
  { value: "this-week", label: "This week" },
  { value: "this-month", label: "This month" },
  { value: "this-quarter", label: "This quarter" },
];

interface PeriodSelectProps {
  value: DashboardPeriod;
  onChange: (period: DashboardPeriod) => void;
}

/** Period for the KPI figures. */
export function PeriodSelect({ value, onChange }: PeriodSelectProps) {
  return (
    <Select
      items={PERIODS}
      value={value}
      onValueChange={(next) => onChange(next as DashboardPeriod)}
    >
      <SelectTrigger aria-label="Period for the figures" className="w-40">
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
  );
}
