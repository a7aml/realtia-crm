"use client";

import { MotionPage } from "@/components/motion/motion-page";
import { ChevronDown, LogOut, Settings2, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { cn } from "cn";
import { BrandLink } from "@/components/brand-link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { homePathFor } from "@/features/auth/home-path";
import { useCurrentUser } from "@/features/auth/hooks/use-current-user";
import { useSignOut } from "@/features/auth/hooks/use-sign-out";
import type { CurrentUser } from "@/features/auth/types";
import { useUnreadMessages } from "@/features/messages/hooks/use-messages";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { OWNER_PATHS } from "@/features/owner-portal/types";
import { PORTAL_PATHS } from "../types";

interface NavLink {
  href: string;
  label: string;
  badge?: "messages";
}

/** The pages of each portal (client-portal.md, owner-portal.md §2). */
function linksFor(user: CurrentUser | undefined): NavLink[] {
  if (user?.role === "CLIENT") {
    return [
      { href: PORTAL_PATHS.home, label: "Home" },
      { href: PORTAL_PATHS.listings, label: "Listings" },
      { href: PORTAL_PATHS.saved, label: "Saved" },
      { href: PORTAL_PATHS.viewings, label: "Viewings" },
      { href: PORTAL_PATHS.deals, label: "Deals" },
      { href: PORTAL_PATHS.documents, label: "Documents" },
      { href: PORTAL_PATHS.messages, label: "Messages", badge: "messages" },
    ];
  }
  if (user?.role === "OWNER") {
    return [
      { href: OWNER_PATHS.home, label: "Home" },
      { href: OWNER_PATHS.properties, label: "Properties" },
      { href: OWNER_PATHS.viewings, label: "Viewings" },
      { href: OWNER_PATHS.documents, label: "Documents" },
      { href: OWNER_PATHS.messages, label: "Messages", badge: "messages" },
    ];
  }
  return [{ href: PORTAL_PATHS.listings, label: "Listings" }];
}

function isActive(pathname: string, href: string): boolean {
  if (href === PORTAL_PATHS.home || href === OWNER_PATHS.home) {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function UnreadBadge() {
  const unread = useUnreadMessages();
  const count = unread.data ?? 0;
  if (count === 0) return null;
  return (
    <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
      {count}
      <span className="sr-only"> unread</span>
    </span>
  );
}

function UserMenu({ user }: { user: CurrentUser }) {
  const router = useRouter();
  const signOut = useSignOut();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" className="gap-1 px-2" />}
      >
        <UserRound aria-hidden="true" />
        <span className="hidden max-w-32 truncate sm:inline">
          {user.firstName}
        </span>
        <ChevronDown aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {user.role === "CLIENT" && (
          <DropdownMenuItem render={<Link href={PORTAL_PATHS.preferences} />}>
            <Settings2 aria-hidden="true" />
            Preferences
          </DropdownMenuItem>
        )}
        <DropdownMenuItem render={<Link href={PORTAL_PATHS.account} />}>
          <UserRound aria-hidden="true" />
          Account
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() =>
            signOut.mutate(undefined, {
              onSuccess: () => router.replace(PORTAL_PATHS.listings),
            })
          }
        >
          <LogOut aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The portal's header: links for the role, the user menu, or sign-in. */
export function PortalNav() {
  const pathname = usePathname();
  const { data: user, isPending } = useCurrentUser();
  const isPortalUser = user?.role === "CLIENT" || user?.role === "OWNER";
  const links = linksFor(isPortalUser ? user : undefined);
  const next = encodeURIComponent(pathname);

  return (
    // On small screens the links take a row of their own, under the brand.
    <div className="contents md:flex md:min-w-0 md:flex-1 md:items-center md:justify-end md:gap-2">
      <nav
        aria-label="Portal"
        className="order-last -mx-1 flex w-full min-w-0 items-center gap-1 overflow-x-auto px-1 [scrollbar-width:none] md:order-none md:w-auto"
      >
        {links.map((link) => {
          const active = isActive(pathname, link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-md px-3 py-1.5 text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                active && "bg-primary-soft text-primary",
              )}
            >
              {link.label}
              {link.badge === "messages" && <UnreadBadge />}
            </Link>
          );
        })}
      </nav>
      {/* min-h-10 holds the buttons' height while the user loads. */}
      <div className="ml-auto flex min-h-10 shrink-0 items-center gap-2 md:ml-0">
        {isPortalUser ? (
          <>
            <NotificationBell user={user} />
            <UserMenu user={user} />
          </>
        ) : user ? (
          // Staff looking at the public listings: back to their app.
          <Button
            variant="outline"
            render={<Link href={homePathFor(user.role)} />}
          >
            Back to Realtia
          </Button>
        ) : isPending ? null : (
          <div className="flex shrink-0 gap-2">
            <Button
              variant="ghost"
              render={<Link href={`/sign-in?next=${next}`} />}
            >
              Sign in
            </Button>
            <Button render={<Link href={`/sign-up?next=${next}`} />}>
              Sign up
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Header and width for portal and public pages. */
export function PortalFrame({
  children,
  width = "max-w-5xl",
}: {
  children: ReactNode;
  width?: string;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-card px-4 py-3 sm:px-8">
        <BrandLink />
        {/* The nav reads the path: a boundary keeps dynamic pages renderable. */}
        {/* The fallback takes the nav's room, so the header keeps its height. */}
        <Suspense
          fallback={
            <>
              <div className="min-h-10 flex-1" />
              <div className="order-last h-8 w-full md:hidden" />
            </>
          }
        >
          <PortalNav />
        </Suspense>
      </header>
      <main className="flex-1 px-4 py-6 sm:px-8">
        <MotionPage className={cn("mx-auto flex w-full flex-col", width)}>
          {children}
        </MotionPage>
      </main>
    </div>
  );
}
