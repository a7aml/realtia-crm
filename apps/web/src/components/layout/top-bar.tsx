"use client";

import { Bell, Building, ChevronDown, CircleHelp, Search } from "lucide-react";
import { UnavailableAction } from "@/components/unavailable-action";
import { Button } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import type { CurrentUser } from "@/features/auth/types";
import { UserMenu } from "./user-menu";

// Sample values until agencies and notifications exist in the API.
const SAMPLE_BRANCH = "Realtia Demo Realty / Orchard Branch";
const SAMPLE_UNREAD_NOTIFICATIONS = 3;

export function TopBar({ user }: { user: CurrentUser }) {
  return (
    <header className="sticky top-0 z-10 flex h-16 items-center gap-2 border-b bg-card px-4 sm:gap-4 sm:px-6">
      <SidebarTrigger aria-label="Toggle navigation" />
      <UnavailableAction>
        <button
          type="button"
          className="flex h-10 w-full max-w-md min-w-0 items-center gap-2 rounded-md border bg-card px-3 text-sm text-muted-foreground"
        >
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Search properties, clients, deals…</span>
          <kbd className="ml-auto hidden rounded-sm border px-1 text-xs sm:inline">
            ⌘K
          </kbd>
        </button>
      </UnavailableAction>

      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        <UnavailableAction>
          <Button variant="outline" className="hidden lg:inline-flex">
            <Building aria-hidden="true" />
            <span className="max-w-56 truncate">{SAMPLE_BRANCH}</span>
            <ChevronDown aria-hidden="true" />
          </Button>
        </UnavailableAction>
        <UnavailableAction>
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label={`Notifications, ${SAMPLE_UNREAD_NOTIFICATIONS} unread`}
          >
            <Bell aria-hidden="true" />
            <span className="absolute top-1.5 right-1.5 flex size-4 items-center justify-center rounded-full bg-destructive text-xs font-medium text-primary-foreground tabular-nums">
              {SAMPLE_UNREAD_NOTIFICATIONS}
            </span>
          </Button>
        </UnavailableAction>
        <UnavailableAction>
          <Button variant="ghost" size="icon" aria-label="Help">
            <CircleHelp aria-hidden="true" />
          </Button>
        </UnavailableAction>
        <UserMenu user={user} />
      </div>
    </header>
  );
}
