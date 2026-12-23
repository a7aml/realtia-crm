"use client";

import { type ReactNode, Suspense, useState } from "react";
import { MotionPage } from "@/components/motion/motion-page";
import { Skeleton } from "@/components/ui/skeleton";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AssistantLauncher } from "@/features/assistant/components/assistant-launcher";
import { RequireRole } from "@/features/auth/components/require-role";
import type { UserRole } from "@/features/auth/types";
import { useMediaQuery } from "@/hooks/use-mobile";
import { AppSidebar } from "./app-sidebar";
import { ADMIN_NAV, AGENT_NAV, type NavItem } from "./nav-items";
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

interface AppShellProps {
  role: UserRole;
  nav: NavItem[];
  homeHref: string;
  children: ReactNode;
}

/** Sidebar, top bar and content, for signed-in users of one role only. */
function AppShell({ role, nav, homeHref, children }: AppShellProps) {
  const isWide = useMediaQuery(WIDE_SCREEN);
  // Follows the screen size until the user toggles the sidebar themselves.
  const [chosenOpen, setChosenOpen] = useState<boolean | null>(null);
  // The session gate and sidebar read the URL; on routes with params known
  // only at request time (e.g. /admin/agents/[id]) that needs a boundary.
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <RequireRole role={role} fallback={<ShellSkeleton />}>
        {(user) => (
          <SidebarProvider
            open={chosenOpen ?? isWide}
            onOpenChange={setChosenOpen}
          >
            <AppSidebar user={user} nav={nav} homeHref={homeHref} />
            <SidebarInset className="min-w-0">
              <TopBar user={user} />
              {/* SidebarInset is the page's <main>; this only pads it. */}
              <MotionPage className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
                {children}
              </MotionPage>
            </SidebarInset>
            {/* ai-assistant.md §9: agents only, on every page. */}
            {user.role === "AGENT" && <AssistantLauncher />}
          </SidebarProvider>
        )}
      </RequireRole>
    </Suspense>
  );
}

export function AgentShell({ children }: { children: ReactNode }) {
  return (
    <AppShell role="AGENT" nav={AGENT_NAV} homeHref="/dashboard">
      {children}
    </AppShell>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <AppShell role="ADMIN" nav={ADMIN_NAV} homeHref="/admin/dashboard">
      {children}
    </AppShell>
  );
}
