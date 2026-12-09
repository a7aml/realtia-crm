"use client";

import type { LucideIcon } from "lucide-react";
import { CircleAlert, RotateCw } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api-error";

interface SectionErrorProps {
  error: unknown;
  onRetry: () => void;
}

/** Fades a state in when it replaces a section's skeleton or content. */
const STATE_ENTER =
  "animate-in fade-in-0 slide-in-from-bottom-1 duration-(--motion-base) ease-enter";

/** Error state for a data section: plain message, retry, reference id. */
export function SectionError({ error, onRetry }: SectionErrorProps) {
  const requestId = error instanceof ApiError ? error.requestId : undefined;
  return (
    <div
      role="alert"
      className={cn("flex flex-col items-start gap-3 py-6", STATE_ENTER)}
    >
      <p className="flex items-center gap-2 text-sm">
        <CircleAlert className="size-4 text-destructive" aria-hidden="true" />
        This section could not be loaded.
      </p>
      {requestId && (
        <p className="text-xs text-muted-foreground">Reference: {requestId}</p>
      )}
      <Button variant="outline" onClick={onRetry}>
        <RotateCw aria-hidden="true" />
        Try again
      </Button>
    </div>
  );
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}

/** Empty state: what is missing and the one action that fixes it. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-start gap-2 py-6", STATE_ENTER)}>
      <Icon className="size-5 text-muted-foreground" aria-hidden="true" />
      <p className="text-sm font-medium">{title}</p>
      {description && (
        <p className="text-sm text-muted-foreground">{description}</p>
      )}
      {action}
    </div>
  );
}
