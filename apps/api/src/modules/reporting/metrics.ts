/**
 * Report formulas (reports.md decisions), kept pure so each is tested on
 * its own. Rates are 0–1, rounded to 4 decimals; null when undefined.
 */
const ratio = (part: number, whole: number): number | null =>
  whole === 0 ? null : Math.round((part / whole) * 10_000) / 10_000;

/** Won ÷ (won + lost), for deals closed in the period. */
export const winRate = (won: number, lost: number) => ratio(won, won + lost);

/** Lead sources: won deals ÷ new clients (may exceed 1). */
export const leadConversion = (wonDeals: number, newClients: number) =>
  ratio(wonDeals, newClients);

/** Viewed client + listing pairs that have a deal ÷ all viewed pairs. */
export const viewingConversion = (withDeal: number, viewed: number) =>
  ratio(withDeal, viewed);

/** No-shows ÷ (completed + no-shows). */
export const noShowRate = (noShows: number, completed: number) =>
  ratio(noShows, completed + noShows);

/** Average value of won deals (decimal string), or null with none. */
export function averageValue(total: string, count: number): string | null {
  if (count === 0) return null;
  return (Number(total) / count).toFixed(2);
}

const DAY_MS = 86_400_000;

/** Open deals whose last stage change is at or before this are stuck. */
export function stuckBefore(now: Date, thresholdDays: number): Date {
  return new Date(now.getTime() - thresholdDays * DAY_MS);
}

/** Whole days between two instants (days on market, days in stage). */
export function daysBetween(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / DAY_MS);
}

/** Listings report: worth a look when viewed often but never offered on. */
export const needsAttention = (viewings: number, offers: number) =>
  viewings >= 5 && offers === 0;
