import type { LucideIcon } from "lucide-react";
import {
  Mail,
  MessageCircle,
  MessageSquare,
  NotebookPen,
  Phone,
  Smartphone,
  Users,
} from "lucide-react";
import type { RecordType } from "@/features/documents/types";

export type ActivityType =
  "CALL" | "EMAIL" | "MEETING" | "NOTE" | "MESSAGE" | "WHATSAPP" | "SMS";

export type ActivitiesMode = "agent" | "admin";

export interface Activity {
  id: string;
  type: ActivityType;
  subject: string | null;
  body: string | null;
  occurredAt: string;
  createdAt: string;
  loggedBy: { id: string; name: string };
  record: { type: RecordType; id: string } | null;
  /** On a deal page: logged on the deal's client. */
  fromClient: boolean;
  canEdit: boolean;
  canDelete: boolean;
  /** Admins delete with a reason. */
  needsReason: boolean;
  editableUntil: string;
}

export interface ActivityPage {
  items: Activity[];
  page: number;
  pageSize: number;
  total: number;
  canLog: boolean;
}

export interface ActivityInput {
  type: ActivityType;
  subject: string | null;
  body: string | null;
  occurredAt: string;
}

/** activities.md §1, in the order people pick them. */
export const ACTIVITY_LABELS: Record<ActivityType, string> = {
  CALL: "Call",
  EMAIL: "Email",
  MEETING: "Meeting",
  NOTE: "Note",
  MESSAGE: "Message",
  WHATSAPP: "WhatsApp",
  SMS: "SMS",
};

export const ACTIVITY_ICONS: Record<ActivityType, LucideIcon> = {
  CALL: Phone,
  EMAIL: Mail,
  MEETING: Users,
  NOTE: NotebookPen,
  MESSAGE: MessageSquare,
  WHATSAPP: MessageCircle,
  SMS: Smartphone,
};
