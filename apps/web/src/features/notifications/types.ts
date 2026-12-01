// Mirrors the API's notification contract
// (apps/api/src/modules/notifications/dto/notification.dto.ts).
export type NotificationType =
  | "VIEWING_REQUESTED"
  | "VIEWING_UPDATED"
  | "OFFER_RECEIVED"
  | "OFFER_UPDATED"
  | "CONTRACT_UPDATED"
  | "MESSAGE_RECEIVED"
  | "TASK_DUE"
  | "SYSTEM"
  | "REASSIGNMENT"
  | "COMMISSION_UPDATED"
  | "EXPORT_UPDATED";

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  /** A page in the app, opened when the notification is chosen. */
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPage {
  items: AppNotification[];
  nextCursor: string | null;
}
