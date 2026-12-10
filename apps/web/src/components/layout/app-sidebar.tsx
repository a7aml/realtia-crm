"use client";

import { Building2 } from "lucide-react";
import { m } from "motion/react";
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
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import type { CurrentUser } from "@/features/auth/types";
import { ROLE_LABELS } from "@/features/auth/types";
import { useUnreadMessages } from "@/features/messages/hooks/use-messages";
import { SPRING } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { NavItem } from "./nav-items";
import { CurrentUserAvatar } from "./user-avatar";

// Active item: primary text over a soft primary pill that slides from the
// last active item to the new one. The pill replaces the hover color.
const ITEM = cn(
  "relative isolate data-active:bg-transparent data-active:text-primary hover:data-active:bg-transparent",
  "transition-[width,height,padding,background-color,color] duration-(--motion-fast) ease-enter",
  // A 2px nudge of the icon on hover (movement only when motion is allowed).
  "[&_svg]:transition-transform [&_svg]:duration-(--motion-fast) motion-safe:hover:[&_svg]:translate-x-0.5",
);

/** Unread messages next to "Messages" (messages.md §3). */
function MessagesBadge() {
  const unread = useUnreadMessages();
  const count = unread.data ?? 0;
  if (count === 0) return null;
  return (
    <SidebarMenuBadge className="bg-primary text-primary-foreground">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> unread</span>
    </SidebarMenuBadge>
  );
}

function NavLink({ item, isActive }: { item: NavItem; isActive: boolean }) {
  const content = (
    <>
      {isActive && (
        <m.span
          layoutId="nav-active-pill"
          aria-hidden="true"
          className="absolute inset-0 -z-10 rounded-md bg-primary-soft"
          transition={SPRING}
        />
      )}
      <item.icon aria-hidden="true" />
      <span className="transition-opacity duration-(--motion-fast) group-data-[collapsible=icon]:opacity-0">
        {item.label}
      </span>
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
      className={ITEM}
      render={
        <Link href={item.href} aria-current={isActive ? "page" : undefined} />
      }
    >
      {content}
    </SidebarMenuButton>
  );
}

interface AppSidebarProps {
  user: CurrentUser;
  nav: NavItem[];
  homeHref: string;
}

/** A section is active on its own page and on the pages below it. */
function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppSidebar({ user, nav, homeHref }: AppSidebarProps) {
  const pathname = usePathname();
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-16 justify-center border-b">
        <Link
          href={homeHref}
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
              {nav.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <NavLink
                    item={item}
                    isActive={isActivePath(pathname, item.href)}
                  />
                  {item.badge === "messages" && item.isAvailable && (
                    <MessagesBadge />
                  )}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </nav>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t">
        <div className="flex items-center gap-3 px-1 py-2">
          <CurrentUserAvatar user={user} />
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
