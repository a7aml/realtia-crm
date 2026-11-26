import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { PROPERTY_STATUS } from "@/lib/status-colors";
import { formatFacts, formatListingPrice } from "../format";
import {
  PROPERTIES_BASE_PATH,
  type PropertiesMode,
  type PropertyListItem,
} from "../types";
import { PropertyCover } from "./property-cover";

/**
 * Property cards: image, price, title, key facts and one status badge
 * (design rules §5). The whole card opens the listing.
 */
function PropertyCard({
  property,
  href,
}: {
  property: PropertyListItem;
  href: string;
}) {
  const status = PROPERTY_STATUS[property.status];
  const place = [property.district, property.city].filter(Boolean).join(", ");
  return (
    <Card className="gap-0 overflow-hidden py-0 transition-colors hover:bg-muted/40">
      <Link
        href={href}
        className="flex flex-col rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <PropertyCover
          cover={property.cover}
          alt={property.title}
          size="thumbnail"
          className="aspect-[3/2] w-full"
        />
        <CardContent className="flex flex-col gap-2 py-4">
          <div className="flex items-start justify-between gap-3">
            <p className="text-base font-semibold tabular-nums">
              {formatListingPrice(property.price, property.listingType)}
            </p>
            <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
          </div>
          <p className="line-clamp-1 text-sm font-medium">{property.title}</p>
          <p className="text-sm text-muted-foreground">
            {formatFacts(property) || "No details yet"}
          </p>
          <p className="text-xs text-muted-foreground">{place}</p>
        </CardContent>
      </Link>
    </Card>
  );
}

export function PropertiesGrid({
  properties,
  mode,
  isFetching,
}: {
  properties: PropertyListItem[];
  mode: PropertiesMode;
  isFetching: boolean;
}) {
  return (
    <ul
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      aria-busy={isFetching}
    >
      {properties.map((property) => (
        <li key={property.id} className={isFetching ? "opacity-60" : undefined}>
          <PropertyCard
            property={property}
            href={`${PROPERTIES_BASE_PATH[mode]}/${property.id}`}
          />
        </li>
      ))}
    </ul>
  );
}
