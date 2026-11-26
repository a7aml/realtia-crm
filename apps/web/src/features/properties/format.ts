import { formatAreaSqft, formatMoney, type Money } from "@/lib/format";
import type { ListingType } from "./types";

/** "S$1,850,000", or "S$4,500 / month" for a rental (decision 2026-11-26). */
export function formatListingPrice(
  price: Money,
  listingType: ListingType,
): string {
  const amount = formatMoney(price);
  return listingType === "RENT" ? `${amount} / month` : amount;
}

interface Facts {
  bedrooms: number | null;
  bathrooms: number | null;
  sizeSqm: string | null;
}

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

/** "3 beds · 2 baths · 1,184 sqft", skipping what is unknown. */
export function formatFacts({ bedrooms, bathrooms, sizeSqm }: Facts): string {
  return [
    bedrooms !== null && plural(bedrooms, "bed"),
    bathrooms !== null && plural(bathrooms, "bath"),
    sizeSqm !== null && formatAreaSqft(Number(sizeSqm)),
  ]
    .filter(Boolean)
    .join(" · ");
}
