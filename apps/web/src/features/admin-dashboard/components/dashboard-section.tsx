"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState, SectionError } from "@/components/data-states";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface SectionQuery<T> {
  data: T | undefined;
  error: unknown;
  refetch: () => unknown;
}

interface DashboardSectionProps<T> {
  title: string;
  description?: string;
  query: SectionQuery<T>;
  /** True when the loaded data has nothing to show. */
  isEmpty: (data: T) => boolean;
  empty: { icon: LucideIcon; title: string; description?: string };
  skeletonClassName?: string;
  children: (data: T) => ReactNode;
}

/**
 * One dashboard section with every state (design rules §6): skeleton while
 * loading, error with retry and reference, empty, then the content.
 */
export function DashboardSection<T>({
  title,
  description,
  query,
  isEmpty,
  empty,
  skeletonClassName = "h-48",
  children,
}: DashboardSectionProps<T>) {
  let body: ReactNode;
  if (query.error && query.data === undefined) {
    body = (
      <SectionError error={query.error} onRetry={() => void query.refetch()} />
    );
  } else if (query.data === undefined) {
    body = (
      <Skeleton
        className={`w-full ${skeletonClassName}`}
        aria-label={`Loading ${title.toLowerCase()}`}
      />
    );
  } else if (isEmpty(query.data)) {
    body = <EmptyState {...empty} />;
  } else {
    body = children(query.data);
  }
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
