import Image from "next/image";
import { cn } from "cn";

/** A screenshot of the app (1440×900, from the demo data), framed by a border. */
export function Screenshot({
  src,
  alt,
  sizes,
  preload = false,
  className,
}: {
  src: string;
  alt: string;
  sizes: string;
  /** Only for the first screenshot on the page (it is the largest paint). */
  preload?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("overflow-hidden rounded-lg border bg-card", className)}>
      <Image
        src={src}
        alt={alt}
        width={1440}
        height={900}
        sizes={sizes}
        preload={preload}
        className="h-auto w-full"
      />
    </div>
  );
}
