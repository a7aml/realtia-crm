"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "cn";
import type { PropertyPhoto } from "../types";
import { PropertyCover } from "./property-cover";

/** The cover first, then the others; thumbnails switch the main photo. */
export function PropertyGallery({
  photos,
  title,
}: {
  photos: PropertyPhoto[];
  title: string;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const ordered = [...photos].sort(
    (a, b) =>
      Number(b.isCover) - Number(a.isCover) || a.sortOrder - b.sortOrder,
  );
  const selected =
    ordered.find((photo) => photo.id === selectedId) ?? ordered[0];

  return (
    <section aria-label="Photos" className="flex flex-col gap-3">
      <PropertyCover
        cover={selected?.urls ?? null}
        alt={title}
        size="large"
        priority
        className="aspect-[3/2] w-full max-w-3xl rounded-lg"
      />
      {ordered.length > 1 && (
        <ul className="flex max-w-3xl gap-2 overflow-x-auto pb-1">
          {ordered.map((photo, index) => (
            <li key={photo.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setSelectedId(photo.id)}
                aria-label={`Show photo ${index + 1} of ${ordered.length}`}
                aria-pressed={photo.id === selected?.id}
                className={cn(
                  "relative block h-16 w-24 overflow-hidden rounded-md border-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  photo.id === selected?.id
                    ? "border-primary"
                    : "border-transparent",
                )}
              >
                <Image
                  src={photo.urls.thumbnail}
                  alt=""
                  fill
                  unoptimized
                  sizes="96px"
                  className="object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
