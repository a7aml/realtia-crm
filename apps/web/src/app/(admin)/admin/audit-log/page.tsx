import type { Metadata } from "next";
import { Suspense } from "react";
import { TableSkeleton } from "@/components/list/table-skeleton";
import { AuditLogView } from "@/features/audit-log/components/audit-log-view";

export const metadata: Metadata = { title: "Audit log" };

export default function AuditLogPage() {
  // The view reads its filters from the URL (History links).
  return (
    <Suspense fallback={<TableSkeleton label="Loading the audit log" />}>
      <AuditLogView />
    </Suspense>
  );
}
