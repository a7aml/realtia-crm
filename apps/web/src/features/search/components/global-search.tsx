"use client";

import {
  Building,
  Compass,
  Handshake,
  KeyRound,
  Loader2,
  type LucideIcon,
  Search,
  Users,
} from "lucide-react";
import { m } from "motion/react";
import { useRouter } from "next/navigation";
import { type KeyboardEvent, useEffect, useId, useState } from "react";
import { cn } from "cn";
import {
  ADMIN_NAV,
  AGENT_NAV,
  type NavItem,
} from "@/components/layout/nav-items";
import { StatusBadge } from "@/components/status-badge";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { CurrentUser } from "@/features/auth/types";
import { describeError } from "@/features/auth/error-messages";
import { formatListingPrice } from "@/features/properties/format";
import { useDebounced } from "@/hooks/use-debounced";
import { ApiError } from "@/lib/api-error";
import { DURATION, EASE, staggerDelay } from "@/lib/motion";
import {
  CLIENT_STATUS,
  DEAL_STAGE,
  PROPERTY_STATUS,
  type StatusTone,
} from "@/lib/status-colors";
import {
  MIN_QUERY_LENGTH,
  type SearchResult,
  useGlobalSearch,
} from "../search-api";

const SEARCH_DELAY_MS = 300;

interface Option {
  key: string;
  href: string;
  title: string;
  detail?: string;
  badge?: { label: string; tone: StatusTone };
  /** A "View all" row ends each group. */
  isViewAll?: boolean;
  /** Overrides the section's icon (pages). */
  icon?: LucideIcon;
}

interface Section {
  title: string;
  icon: LucideIcon;
  options: Option[];
}

const statusOf = (
  map: Record<string, { label: string; tone: StatusTone }>,
  value: string,
) => map[value] ?? { label: value, tone: "neutral" as const };

/** The four groups as rows, with links right for the user (§3). */
function sectionsOf(
  result: SearchResult,
  query: string,
  isAdmin: boolean,
): Section[] {
  const base = isAdmin ? "/admin" : "";
  const viewAll = (path: string, total: number, shown: number): Option[] =>
    total > shown
      ? [
          {
            key: `${path}-all`,
            href: `${base}${path}?search=${encodeURIComponent(query)}`,
            title: `View all ${total}`,
            isViewAll: true,
          },
        ]
      : [];
  const sections: Section[] = [
    {
      title: "Clients",
      icon: Users,
      options: [
        ...result.clients.items.map((hit) => ({
          key: `client-${hit.id}`,
          href: `${base}/clients/${hit.id}`,
          title: hit.name,
          detail: hit.agentName ?? undefined,
          badge: statusOf(CLIENT_STATUS, hit.status),
        })),
        ...viewAll(
          "/clients",
          result.clients.total,
          result.clients.items.length,
        ),
      ],
    },
    {
      title: "Owners",
      icon: KeyRound,
      options: [
        ...result.owners.items.map((hit) => ({
          key: `owner-${hit.id}`,
          href: `${base}/owners/${hit.id}`,
          title: hit.name,
          detail: [
            `${hit.propertyCount} ${hit.propertyCount === 1 ? "property" : "properties"}`,
            hit.agentName,
          ]
            .filter(Boolean)
            .join(" · "),
        })),
        ...viewAll("/owners", result.owners.total, result.owners.items.length),
      ],
    },
    {
      title: "Properties",
      icon: Building,
      options: [
        ...result.properties.items.map((hit) => ({
          key: `property-${hit.id}`,
          href: `${base}/properties/${hit.id}`,
          title: hit.title,
          detail: [
            formatListingPrice(hit.price, hit.listingType),
            hit.shared ? "Shared" : null,
          ]
            .filter(Boolean)
            .join(" · "),
          badge: statusOf(PROPERTY_STATUS, hit.status),
        })),
        ...viewAll(
          "/properties",
          result.properties.total,
          result.properties.items.length,
        ),
      ],
    },
    {
      title: "Deals",
      icon: Handshake,
      options: [
        ...result.deals.items.map((hit) => ({
          key: `deal-${hit.id}`,
          href: `${base}/deals/${hit.id}`,
          title: hit.propertyTitle,
          detail: hit.clientName,
          badge: statusOf(DEAL_STAGE, hit.stage),
        })),
        ...viewAll("/deals", result.deals.total, result.deals.items.length),
      ],
    },
  ];
  return sections.filter((section) => section.options.length > 0);
}

/**
 * Pages of the user's own navigation whose name matches (all of them while
 * nothing is typed): the same pages the sidebar shows, never more.
 */
function pagesSection(nav: NavItem[], text: string): Section | null {
  const term = text.trim().toLowerCase();
  const options = nav
    .filter((item) => item.isAvailable)
    .filter((item) => item.label.toLowerCase().includes(term))
    .map((item) => ({
      key: `page-${item.href}`,
      href: item.href,
      title: item.label,
      icon: item.icon,
    }));
  return options.length > 0 ? { title: "Pages", icon: Compass, options } : null;
}

function SearchPanel({
  isAdmin,
  onClose,
}: {
  isAdmin: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const listId = useId();
  const [text, setText] = useState("");
  const query = useDebounced(text, SEARCH_DELAY_MS);
  const search = useGlobalSearch(query);
  const [active, setActive] = useState(0);
  const tooShort = text.trim().length < MIN_QUERY_LENGTH;
  const pages = pagesSection(isAdmin ? ADMIN_NAV : AGENT_NAV, text);
  const sections = [
    ...(pages ? [pages] : []),
    ...(search.data && !tooShort
      ? sectionsOf(search.data, query.trim(), isAdmin)
      : []),
  ];
  const options = sections.flatMap((section) => section.options);
  const current = options[Math.min(active, options.length - 1)];

  const go = (option: Option | undefined) => {
    if (!option) return;
    onClose();
    router.push(option.href);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => (index + 1) % Math.max(options.length, 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(
        (index) =>
          (index - 1 + Math.max(options.length, 1)) %
          Math.max(options.length, 1),
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      go(current);
    }
  };

  let status: React.ReactNode = null;
  if (tooShort && text.trim() !== "" && !pages) {
    status =
      "Type at least 2 letters: a name, email, phone, address or postal code.";
  } else if (search.error) {
    status =
      search.error instanceof ApiError && search.error.status === 429
        ? "Too many searches, wait a moment."
        : describeError(search.error).message;
  } else if (search.data && options.length === 0 && !search.isFetching) {
    status = `Nothing matches “${query.trim()}”.`;
  }

  return (
    // A grid item in the dialog: min-w-0 lets long titles truncate.
    <div className="flex min-w-0 flex-col">
      <div className="flex items-center gap-2 border-b px-3">
        <Search
          className="size-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          autoFocus
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          maxLength={100}
          placeholder="Go to a page, or search clients, owners, properties, deals…"
          aria-label="Search"
          role="combobox"
          aria-expanded={options.length > 0}
          aria-controls={listId}
          aria-activedescendant={
            current ? `${listId}-${current.key}` : undefined
          }
          aria-autocomplete="list"
          className="h-12 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        {search.isFetching && !tooShort && (
          <Loader2
            className="size-4 animate-spin text-muted-foreground"
            aria-label="Searching"
          />
        )}
      </div>
      <div className="max-h-[60dvh] overflow-y-auto p-2" aria-live="polite">
        {status === null && tooShort && text.trim() !== "" && (
          <p className="px-2 pb-2 text-xs text-muted-foreground">
            Type at least 2 letters to search records.
          </p>
        )}
        {status && (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground">
            {status}
          </p>
        )}
        <ul
          id={listId}
          role="listbox"
          aria-label="Results"
          className="flex flex-col gap-2"
        >
          {sections.map((section) => (
            <li key={section.title} role="presentation">
              <p className="px-2 py-1 text-xs font-medium text-muted-foreground">
                {section.title}
              </p>
              <ul role="presentation">
                {section.options.map((option) => {
                  const isActive = option === current;
                  const Icon = option.icon ?? section.icon;
                  return (
                    <m.li
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: DURATION.fast,
                        ease: EASE.out,
                        delay: staggerDelay(options.indexOf(option), 0.015),
                      }}
                      key={option.key}
                      id={`${listId}-${option.key}`}
                      role="option"
                      aria-selected={isActive}
                      onMouseMove={() => setActive(options.indexOf(option))}
                      onMouseDown={(event) => {
                        // Keep focus in the input; open on click.
                        event.preventDefault();
                        go(option);
                      }}
                      className={cn(
                        "relative isolate flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm",
                        option.isViewAll && "text-primary",
                      )}
                    >
                      {isActive && (
                        // The highlight slides to the active row.
                        <m.span
                          layoutId={`${listId}-highlight`}
                          aria-hidden="true"
                          className="absolute inset-0 -z-10 rounded-md bg-muted"
                          transition={{
                            duration: DURATION.fast,
                            ease: EASE.out,
                          }}
                        />
                      )}
                      {!option.isViewAll && (
                        <Icon
                          className="size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      )}
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate">{option.title}</span>
                        {option.detail && (
                          <span className="truncate text-xs text-muted-foreground">
                            {option.detail}
                          </span>
                        )}
                      </span>
                      {option.badge && (
                        <StatusBadge tone={option.badge.tone}>
                          {option.badge.label}
                        </StatusBadge>
                      )}
                    </m.li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * The top-bar search (docs/business/global-search.md): ⌘K / Ctrl+K or a
 * click opens it; arrows move, Enter opens, Esc closes.
 */
export function GlobalSearch({ user }: { user: CurrentUser }) {
  const [open, setOpen] = useState(false);
  const isStaff = user.role === "ADMIN" || user.role === "AGENT";

  useEffect(() => {
    if (!isStaff) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isStaff]);

  if (!isStaff) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+K Control+K"
        className="flex h-10 w-full max-w-md min-w-0 items-center gap-2 rounded-md border bg-card px-3 text-sm text-muted-foreground outline-none transition-[max-width,background-color,box-shadow] duration-(--motion-base) ease-enter hover:bg-muted/50 focus-visible:max-w-lg focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">Search properties, clients, deals…</span>
        <kbd className="ml-auto hidden rounded-sm border px-1 text-xs sm:inline">
          ⌘K
        </kbd>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="top-[15%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
          showCloseButton={false}
        >
          <DialogTitle className="sr-only">Search</DialogTitle>
          {open && (
            <SearchPanel
              isAdmin={user.role === "ADMIN"}
              onClose={() => setOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
