import { Building2 } from "lucide-react";
import Link from "next/link";

/** The product name, linking home. Used in every page header. */
export function BrandLink() {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-2 rounded-md text-base font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Building2 className="size-5 text-primary" aria-hidden="true" />
      Realtia
    </Link>
  );
}
