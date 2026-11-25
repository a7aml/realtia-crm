import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { type StatusTone, TONE_CLASSES } from "@/lib/status-colors";

interface StatusBadgeProps {
  tone: StatusTone;
  children: string;
  className?: string;
}

/** A status badge. Colors come only from the status map (lib/status-colors). */
export function StatusBadge({ tone, children, className }: StatusBadgeProps) {
  return (
    <Badge className={cn(TONE_CLASSES[tone], className)}>{children}</Badge>
  );
}
