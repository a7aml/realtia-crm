import { apiRequest } from "@/lib/api-client";
import type { AppNotification, NotificationPage } from "../types";

export const notificationsApi = {
  page: (options: { unread: boolean; after: string | null; limit: number }) => {
    const params = new URLSearchParams({
      limit: String(options.limit),
      unread: String(options.unread),
    });
    if (options.after) params.set("after", options.after);
    return apiRequest<NotificationPage>(`/notifications?${params.toString()}`);
  },
  unreadCount: () =>
    apiRequest<{ count: number }>("/notifications/unread-count"),
  markRead: (id: string) =>
    apiRequest<AppNotification>(`/notifications/${id}/read`, {
      method: "POST",
    }),
  markAllRead: () =>
    apiRequest<{ count: number }>("/notifications/read-all", {
      method: "POST",
    }),
};
