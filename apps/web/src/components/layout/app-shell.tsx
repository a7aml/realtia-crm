"use client";

import { type ReactNode, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { RequireRole } from "@/features/auth/components/require-role";
import { useMediaQuery } from "@/hooks/use-mobile";
import { AppSidebar } from "./app-sidebar";
import { TopBar } from "./top-bar";

function ShellSkeleton() {
  return (
    <div className="flex flex-1" aria-busy="true" aria-label="Loading">
      <div className="hidden w-64 border-r bg-card md:block" />
      <div className="flex flex-1 flex-col gap-6 p-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-32 w-full" />
      </div>
    </div>
  );
}

// Below this width (tablets) the sidebar starts collapsed to icons.
const WIDE_SCREEN = "(min-width: 1280px)";

/** Layout for every agent page: sidebar, top bar, content. Agents only. */
export function AgentShell({ children }: { children: ReactNode }) {
  const isWide = useMediaQuery(WIDE_SCREEN);
  // Follows the screen size until the user toggles the sidebar themselves.
  const [chosenOpen, setChosenOpen] = useState<boolean | null>(null);
  return (
    <RequireRole role="AGENT" fallback={<ShellSkeleton />}>
      {(user) => (
        <SidebarProvider
          open={chosenOpen ?? isWide}
          onOpenChange={setChosenOpen}
        >
          <AppSidebar user={user} />
          <SidebarInset>
            <TopBar user={user} />
            <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
          </SidebarInset>
        </SidebarProvider>
      )}
    </RequireRole>
  );
}
