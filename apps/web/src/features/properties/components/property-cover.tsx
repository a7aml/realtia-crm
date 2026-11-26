import { Building } from "lucide-react";
import Image from "next/image";
import { cn } from "cn";
import type { ImageUrls } from "../types";

interface PropertyCoverProps {
  cover: ImageUrls | null;
  alt: string;
  size: "thumbnail" | "medium" | "large";
  className?: string;
  priority?: boolean;
}

/**
 * A listing photo. Delivery URLs are already resized and signed by the
 * storage CDN, so Next.js serves them as they are (unoptimized).
 */
export function PropertyCover({
  cover,
  alt,
  size,
  className,
  priority = false,
}: PropertyCoverProps) {
  if (!cover) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-muted text-muted-foreground",
          className,
        )}
        role="img"
        aria-label="No photo yet"
      >
        <Building className="size-6" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div className={cn("relative overflow-hidden bg-muted", className)}>
      <Image
        src={cover[size]}
        alt={alt}
        fill
        unoptimized
        priority={priority}
        sizes="(min-width: 1024px) 33vw, 100vw"
        className="object-cover"
      />
    </div>
  );
}
