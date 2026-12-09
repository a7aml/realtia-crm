import type { LucideIcon } from "lucide-react";
import {
  Building,
  CalendarDays,
  ChartColumn,
  Coins,
  FileText,
  Handshake,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  ScrollText,
  MessageSquare,
  Settings,
  ShieldCheck,
  Tags,
  UserMinus,
  UserRound,
  Users,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** False until the page is built; shown disabled with an explanation. */
  isAvailable: boolean;
  /** A live count next to the label (unread messages). */
  badge?: "messages";
}

export const AGENT_NAV: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    isAvailable: true,
  },
  { label: "Clients", href: "/clients", icon: Users, isAvailable: true },
  { label: "Owners", href: "/owners", icon: KeyRound, isAvailable: true },
  {
    label: "Properties",
    href: "/properties",
    icon: Building,
    isAvailable: true,
  },
  {
    label: "Viewings",
    href: "/viewings",
    icon: CalendarDays,
    isAvailable: true,
  },
  { label: "Deals", href: "/deals", icon: Handshake, isAvailable: true },
  {
    label: "Commissions",
    href: "/commissions",
    icon: Coins,
    isAvailable: true,
  },
  {
    label: "Reports",
    href: "/reports",
    icon: ChartColumn,
    isAvailable: true,
  },
  { label: "Tasks", href: "/tasks", icon: ListChecks, isAvailable: true },
  {
    label: "Messages",
    href: "/messages",
    icon: MessageSquare,
    isAvailable: true,
    badge: "messages",
  },
  {
    label: "Documents",
    href: "/documents",
    icon: FileText,
    isAvailable: true,
  },
];

/** Admin sections; unbuilt sections are left out until they exist. */
export const ADMIN_NAV: NavItem[] = [
  {
    label: "Dashboard",
    href: "/admin/dashboard",
    icon: LayoutDashboard,
    isAvailable: true,
  },
  { label: "Agents", href: "/admin/agents", icon: Users, isAvailable: true },
  {
    label: "Clients",
    href: "/admin/clients",
    icon: UserRound,
    isAvailable: true,
  },
  {
    label: "Owners",
    href: "/admin/owners",
    icon: KeyRound,
    isAvailable: true,
  },
  {
    label: "Properties",
    href: "/admin/properties",
    icon: Building,
    isAvailable: true,
  },
  {
    label: "Viewings",
    href: "/admin/viewings",
    icon: CalendarDays,
    isAvailable: true,
  },
  {
    label: "Deals",
    href: "/admin/deals",
    icon: Handshake,
    isAvailable: true,
  },
  {
    label: "Commissions",
    href: "/admin/commissions",
    icon: Coins,
    isAvailable: true,
  },
  {
    label: "Reports",
    href: "/admin/reports",
    icon: ChartColumn,
    isAvailable: true,
  },
  {
    label: "Documents",
    href: "/admin/documents",
    icon: FileText,
    isAvailable: true,
  },
  {
    label: "Lead sources",
    href: "/admin/lead-sources",
    icon: Tags,
    isAvailable: true,
  },
  {
    label: "Unassigned work",
    href: "/admin/unassigned-work",
    icon: UserMinus,
    isAvailable: true,
  },
  {
    label: "Audit log",
    href: "/admin/audit-log",
    icon: ScrollText,
    isAvailable: true,
  },
  {
    label: "Data requests",
    href: "/admin/privacy-requests",
    icon: ShieldCheck,
    isAvailable: true,
  },
  {
    label: "Settings",
    href: "/admin/settings",
    icon: Settings,
    isAvailable: true,
  },
];
