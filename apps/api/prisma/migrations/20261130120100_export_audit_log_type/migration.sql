-- The audit log can be exported as CSV (audit-log.md §6).
ALTER TABLE "exports" DROP CONSTRAINT "exports_report_type";
ALTER TABLE "exports" ADD CONSTRAINT "exports_report_type" CHECK (
  "reportType" IN ('sales','pipeline','agents','lead-sources','listings','viewings','commissions','audit-log')
);
