"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
import { StatusBadge } from "@/components/status-badge";
import { formatDate } from "@/lib/format";
import { PROPERTY_STATUS } from "@/lib/status-colors";
import { useClientSavedListings } from "../api";

/**
 * On the agent's client page: the listings the client saved in the portal
 * (client-portal.md decisions). Hidden while there are none.
 */
export function ClientSavedListings({
  clientId,
  mode,
}: {
  clientId: string;
  mode: "agent" | "admin";
}) {
  const headingId = useId();
  const saved = useClientSavedListings(clientId);
  const items = saved.data ?? [];
  if (items.length === 0) return null;
  const base = mode === "admin" ? "/admin/properties" : "/properties";
  return (
    <section
      aria-labelledby={headingId}
      className="flex max-w-3xl flex-col gap-4"
    >
      <h2
        id={headingId}
        className="flex items-center gap-2 text-lg font-semibold"
      >
        <Heart className="size-4 text-muted-foreground" aria-hidden="true" />
        Saved in the portal
      </h2>
      <ul className="divide-y rounded-lg border bg-card">
        {items.map((item) => {
          const status = PROPERTY_STATUS[
            item.status as keyof typeof PROPERTY_STATUS
          ] ?? {
            label: item.status,
            tone: "neutral" as const,
          };
          return (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 p-4"
            >
              <span className="flex min-w-0 flex-col">
                <Link
                  href={`${base}/${item.id}`}
                  className="truncate text-sm font-medium underline-offset-4 hover:underline"
                >
                  {item.title}
                </Link>
                <span className="text-xs text-muted-foreground">
                  Saved {formatDate(item.savedAt)}
                </span>
              </span>
              <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
