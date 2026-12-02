"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "cn";
import { BrandLink } from "@/components/brand-link";
import { useUnreadMessages } from "../hooks/use-messages";

const LINKS = [
  { href: "/messages", label: "Messages" },
  { href: "/account", label: "Account" },
];

/** The portal's header links (the rest of the portal comes later). */
export function PortalNav() {
  const pathname = usePathname();
  const unread = useUnreadMessages();
  return (
    <nav aria-label="Portal" className="flex items-center gap-1">
      {LINKS.map((link) => {
        const isActive = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
              isActive && "bg-primary-soft text-primary",
            )}
          >
            {link.label}
            {link.href === "/messages" && (unread.data ?? 0) > 0 && (
              <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
                {unread.data}
                <span className="sr-only"> unread</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

/** Header and width for portal pages. */
export function PortalFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-8">
        <BrandLink />
        <PortalNav />
      </header>
      <main className="flex-1 px-4 py-6 sm:px-8">
        <div className="mx-auto flex w-full max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
