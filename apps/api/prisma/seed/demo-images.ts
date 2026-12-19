/**
 * Seed photos are static placeholders served by the web app
 * (apps/web/public/demo/properties). Their storage keys start with "demo/",
 * so the API never sends them to Cloudinary (docs/business/properties.md).
 */
const PHOTO_COUNT = 7;

function placeholderUrl(seed: number): string {
  return `/demo/properties/property-${(seed % PHOTO_COUNT) + 1}.webp`;
}

export interface DemoImage {
  storageKey: string;
  url: string;
  sortOrder: number;
  isCover: boolean;
}

/** `count` photos for one listing; the first is the cover. */
export function demoImages(
  listingKey: string,
  seed: number,
  count: number,
): DemoImage[] {
  return Array.from({ length: count }, (_, index) => ({
    storageKey: `demo/properties/${listingKey}/${index + 1}`,
    url: placeholderUrl(seed + index),
    sortOrder: index,
    isCover: index === 0,
  }));
}
