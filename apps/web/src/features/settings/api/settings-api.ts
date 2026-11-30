import { apiRequest } from "@/lib/api-client";
import type { Agency, Settings, SettingsInput } from "../types";

export const settingsApi = {
  get: () => apiRequest<Settings>("/admin/settings"),
  update: (input: SettingsInput) =>
    apiRequest<Settings>("/admin/settings", { method: "PUT", body: input }),
  agency: () => apiRequest<Agency>("/agency"),
};
