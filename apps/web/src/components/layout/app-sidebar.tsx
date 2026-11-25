"use client";

import { Building2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UnavailableAction } from "@/components/unavailable-action";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import type { CurrentUser } from "@/features/auth/types";
import { ROLE_LABELS } from "@/features/auth/types";
import { AGENT_NAV, type NavItem } from "./agent-nav";
import { UserAvatar } from "./user-avatar";

// Active item: soft primary tint (design tokens), not the hover color.
const ACTIVE_ITEM = "data-active:bg-primary-soft data-active:text-primary";

function NavLink({ item, isActive }: { item: NavItem; isActive: boolean }) {
  const content = (
    <>
      <item.icon aria-hidden="true" />
      <span>{item.label}</span>
    </>
  );
  if (!item.isAvailable) {
    return (
      <UnavailableAction reason={`${item.label}: not available yet`}>
        <SidebarMenuButton>{content}</SidebarMenuButton>
      </UnavailableAction>
    );
  }
  return (
    <SidebarMenuButton
      isActive={isActive}
      tooltip={item.label}
      className={ACTIVE_ITEM}
      render={
        <Link href={item.href} aria-current={isActive ? "page" : undefined} />
      }
    >
      {content}
    </SidebarMenuButton>
  );
}

export function AppSidebar({ user }: { user: CurrentUser }) {
  const pathname = usePathname();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-16 justify-center border-b">
        <Link
          href="/dashboard"
          className="flex items-center gap-2 rounded-md px-2 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Building2
            className="size-5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span className="truncate group-data-[collapsible=icon]:hidden">
            Realtia
          </span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <nav aria-label="Main">
            <SidebarMenu>
              {AGENT_NAV.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <NavLink item={item} isActive={pathname === item.href} />
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </nav>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t">
        <div className="flex items-center gap-3 px-1 py-2">
          <UserAvatar firstName={user.firstName} lastName={user.lastName} />
          <div className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
            <span className="truncate text-sm font-medium">
              {user.firstName} {user.lastName}
            </span>
            <span className="text-xs text-muted-foreground">
              {ROLE_LABELS[user.role]}
            </span>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
