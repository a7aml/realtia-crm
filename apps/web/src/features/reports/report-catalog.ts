import type { LucideIcon } from "lucide-react";
import {
  Banknote,
  CalendarDays,
  Coins,
  Handshake,
  House,
  Tags,
  Users,
} from "lucide-react";
import type { ReportType } from "./types";

export interface ReportInfo {
  type: ReportType;
  title: string;
  description: string;
  icon: LucideIcon;
  /** reports.md §2: agent performance is for admins only. */
  adminOnly?: boolean;
  /** Table columns the API can sort by (its allowlist), first = default. */
  sorts: string[];
}

/** The seven reports (reports.md §3), in menu order. */
export const REPORTS: ReportInfo[] = [
  {
    type: "sales",
    title: "Sales",
    description: "Won deals and revenue by month, sale and rent.",
    icon: Banknote,
    sorts: ["closedAt", "value"],
  },
  {
    type: "pipeline",
    title: "Pipeline",
    description: "Open deals by stage, stuck deals and why deals were lost.",
    icon: Handshake,
    sorts: ["daysInStage", "value"],
  },
  {
    type: "agents",
    title: "Agent performance",
    description: "Deals won, revenue, win rate and conversion per agent.",
    icon: Users,
    adminOnly: true,
    sorts: [],
  },
  {
    type: "lead-sources",
    title: "Lead sources",
    description: "New clients, deals won and conversion per source.",
    icon: Tags,
    sorts: [],
  },
  {
    type: "listings",
    title: "Listings",
    description: "Days on market, viewings and offers per listing.",
    icon: House,
    sorts: ["daysOnMarket", "viewings", "offers", "title"],
  },
  {
    type: "viewings",
    title: "Viewings",
    description: "Completed, cancelled and no-shows, by weekday and hour.",
    icon: CalendarDays,
    sorts: ["scheduledAt", "rating"],
  },
  {
    type: "commissions",
    title: "Commissions",
    description: "Commissions by agent and status, and paid in the period.",
    icon: Coins,
    sorts: [],
  },
];

export function reportInfo(type: string): ReportInfo | undefined {
  return REPORTS.find((report) => report.type === type);
}

export type ReportMode = "admin" | "agent";

export const reportsBase = (mode: ReportMode) =>
  mode === "admin" ? "/admin/reports" : "/reports";

export const exportsHref = (mode: ReportMode) =>
  mode === "admin" ? "/admin/exports" : "/exports";
