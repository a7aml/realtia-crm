import type { LucideIcon } from "lucide-react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarDays,
  CircleCheck,
  Handshake,
  UserPlus,
} from "lucide-react";
import { cn } from "cn";
import { CountUp } from "@/components/motion/count-up";
import { Card, CardContent } from "@/components/ui/card";
import { formatCount, formatMoney } from "@/lib/format";
import type { ChangeDirection, Kpi } from "../types";

const KPI_ICONS: Record<Kpi["id"], LucideIcon> = {
  "active-deals": Handshake,
  viewings: CalendarDays,
  "new-leads": UserPlus,
  "deals-won": CircleCheck,
};

const CHANGE_STYLE: Record<
  ChangeDirection,
  { icon: LucideIcon; className: string }
> = {
  up: { icon: ArrowUp, className: "text-status-success-foreground" },
  down: { icon: ArrowDown, className: "text-status-danger-foreground" },
  flat: { icon: ArrowRight, className: "text-muted-foreground" },
};

function KpiValue({ value }: { value: Kpi["value"] }) {
  if (value.kind === "money") {
    return (
      <span>
        <CountUp value={formatMoney(value.money)} />
      </span>
    );
  }
  return (
    <span>
      <CountUp value={formatCount(value.count)} />{" "}
      <span className="text-sm font-normal text-muted-foreground">
        {value.unit}
      </span>
    </span>
  );
}

/** One headline figure with its context and change vs the previous period. */
export function KpiCard({ kpi }: { kpi: Kpi }) {
  const Icon = KPI_ICONS[kpi.id];
  const change = kpi.change ? CHANGE_STYLE[kpi.change.direction] : null;
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm text-muted-foreground">{kpi.label}</h2>
          <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
        </div>
        <p className="text-2xl font-semibold tabular-nums">
          <KpiValue value={kpi.value} />
        </p>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
          <span className="text-muted-foreground">{kpi.detail}</span>
          {kpi.change && change && (
            <span
              className={cn(
                "inline-flex items-center gap-1 font-medium",
                change.className,
              )}
            >
              <change.icon className="size-3" aria-hidden="true" />
              {kpi.change.text}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
