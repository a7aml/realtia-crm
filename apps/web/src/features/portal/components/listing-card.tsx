"use client";

import { Building, Heart, Loader2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { describeError } from "@/features/auth/error-messages";
import { useCurrentUser } from "@/features/auth/hooks/use-current-user";
import { formatFacts, formatListingPrice } from "@/features/properties/format";
import { useSavedIds, useToggleSaved } from "../api";
import type { ListingCard as Listing } from "../types";

/** Save or unsave; visitors are asked to sign in first (§2). */
export function SaveButton({
  propertyId,
  variant = "icon",
}: {
  propertyId: string;
  variant?: "icon" | "full";
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: user } = useCurrentUser();
  const isClient = user?.role === "CLIENT";
  const saved = useSavedIds(isClient);
  const toggle = useToggleSaved();
  // Staff and owners do not save listings.
  if (user && !isClient) return null;
  const isSaved = saved.data?.has(propertyId) ?? false;
  const label = isSaved ? "Saved" : "Save";

  const onClick = () => {
    if (!user) {
      router.push(`/sign-in?next=${encodeURIComponent(pathname)}`);
      return;
    }
    toggle.mutate(
      { propertyId, save: !isSaved },
      {
        onSuccess: () =>
          toast.success(isSaved ? "Removed from saved" : "Saved"),
        onError: (error) => toast.error(describeError(error).message),
      },
    );
  };

  const icon = toggle.isPending ? (
    <Loader2 className="animate-spin" aria-hidden="true" />
  ) : (
    <Heart
      aria-hidden="true"
      className={cn(isSaved && "fill-primary text-primary")}
    />
  );
  return variant === "icon" ? (
    <Button
      variant="secondary"
      size="icon"
      aria-label={isSaved ? "Remove from saved" : "Save listing"}
      aria-pressed={isSaved}
      disabled={toggle.isPending}
      onClick={onClick}
      className="bg-card/90 backdrop-blur"
    >
      {icon}
    </Button>
  ) : (
    <Button
      variant="outline"
      aria-pressed={isSaved}
      disabled={toggle.isPending}
      onClick={onClick}
    >
      {icon}
      {label}
    </Button>
  );
}

/** A listing in a grid: photo, price, facts, area (no owner, no unit). */
export function ListingCard({ listing }: { listing: Listing }) {
  const facts = formatFacts({
    bedrooms: listing.bedrooms,
    bathrooms: listing.bathrooms,
    sizeSqm: listing.sizeSqm,
  });
  return (
    <article className="relative flex flex-col overflow-hidden rounded-lg border bg-card">
      <div className="relative aspect-[4/3] bg-muted">
        {listing.cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed CDN URLs
          <img
            src={listing.cover.thumbnail}
            alt=""
            loading="lazy"
            className={cn(
              "size-full object-cover",
              !listing.available && "opacity-60 grayscale",
            )}
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <Building className="size-8" aria-hidden="true" />
          </div>
        )}
        <div className="absolute top-2 right-2 z-10">
          <SaveButton propertyId={listing.id} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <p className="text-lg font-semibold tabular-nums">
          {formatListingPrice(listing.price, listing.listingType)}
        </p>
        <h3 className="text-sm font-medium">
          <Link
            href={`/listings/${listing.id}`}
            className="rounded-sm outline-none after:absolute after:inset-0 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {listing.title}
          </Link>
        </h3>
        {facts && <p className="text-sm text-muted-foreground">{facts}</p>}
        <p className="text-sm text-muted-foreground">
          {[listing.district, listing.city].filter(Boolean).join(", ")}
        </p>
        {!listing.available && (
          <p className="text-sm font-medium text-muted-foreground">
            No longer available
          </p>
        )}
      </div>
    </article>
  );
}
