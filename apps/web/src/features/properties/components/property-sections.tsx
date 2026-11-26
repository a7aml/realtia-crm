import { CalendarDays } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/data-states";
import { Separator } from "@/components/ui/separator";
import { formatAreaSqft, formatDate, formatPhone } from "@/lib/format";
import {
  LISTING_TYPE_LABELS,
  PROPERTY_TYPE_LABELS,
  type PropertiesMode,
  type PropertyDetail,
} from "../types";

export function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex max-w-3xl flex-col gap-4">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Rows({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="flex flex-col">
      {rows.map(({ label, value }, index) => (
        <div key={label}>
          {index > 0 && <Separator />}
          <div className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-4">
            <dt className="w-40 shrink-0 text-sm text-muted-foreground">
              {label}
            </dt>
            <dd className="text-sm break-words whitespace-pre-line">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}

const orDash = (value: string | number | null) =>
  value === null || value === "" ? "—" : String(value);

export function PropertyFacts({ property }: { property: PropertyDetail }) {
  const address = [
    property.addressLine,
    property.district,
    property.postalCode && `${property.city} ${property.postalCode}`,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <Section id="facts-heading" title="Details">
      <Rows
        rows={[
          {
            label: "Type",
            value: `${PROPERTY_TYPE_LABELS[property.propertyType]}, ${LISTING_TYPE_LABELS[property.listingType].toLowerCase()}`,
          },
          { label: "Address", value: address },
          { label: "Bedrooms", value: orDash(property.bedrooms) },
          { label: "Bathrooms", value: orDash(property.bathrooms) },
          {
            label: "Size",
            value: property.sizeSqm
              ? `${formatAreaSqft(Number(property.sizeSqm))} (${Number(property.sizeSqm)} m²)`
              : "—",
          },
          { label: "Year built", value: orDash(property.yearBuilt) },
          {
            label: "Features",
            value: property.features.length
              ? property.features.join(", ")
              : "—",
          },
          {
            label: "Published",
            value: property.publishedAt
              ? formatDate(property.publishedAt)
              : "Not yet",
          },
        ]}
      />
      {property.description && (
        <p className="max-w-[70ch] text-sm whitespace-pre-line">
          {property.description}
        </p>
      )}
    </Section>
  );
}

/**
 * The owner for the listing agent and admins; on another agent's shared
 * listing, only who lists it (properties.md §1).
 */
export function PropertyContacts({
  property,
  mode,
}: {
  property: PropertyDetail;
  mode: PropertiesMode;
}) {
  const agentName = property.agent
    ? `${property.agent.firstName} ${property.agent.lastName}`
    : "—";
  const owner = property.owner;
  const rows = [
    ...(owner
      ? [
          { label: "Owner", value: `${owner.firstName} ${owner.lastName}` },
          { label: "Owner email", value: orDash(owner.email) },
          {
            label: "Owner phone",
            value: owner.phone ? formatPhone(owner.phone) : "—",
          },
        ]
      : []),
    ...(property.isMine ? [] : [{ label: "Listing agent", value: agentName }]),
  ];
  if (rows.length === 0) return null;
  return (
    <Section id="contacts-heading" title={owner ? "Owner" : "Listing agent"}>
      {!owner && mode === "agent" && (
        <p className="text-sm text-muted-foreground">
          Another agent&apos;s listing. Contact them to arrange details with the
          owner.
        </p>
      )}
      <Rows rows={rows} />
    </Section>
  );
}

export function PropertyViewings() {
  return (
    <Section id="viewings-heading" title="Viewings">
      <EmptyState
        icon={CalendarDays}
        title="Viewings are coming soon"
        description="Viewings booked for this listing will be listed here."
      />
    </Section>
  );
}
