import { History } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { AuditEntityType } from "../types";

/** Opens the audit log at one record's whole history (audit-log.md §5). */
export function HistoryLink({
  entityType,
  entityId,
  name,
}: {
  entityType: AuditEntityType;
  entityId: string;
  name: string;
}) {
  const params = new URLSearchParams({
    entityType,
    entityId,
    name,
    period: "all-time",
  });
  return (
    <Button
      variant="ghost"
      className="w-fit"
      render={<Link href={`/admin/audit-log?${params.toString()}`} />}
    >
      <History aria-hidden="true" />
      History
    </Button>
  );
}
