"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { settingsApi } from "../api/settings-api";
import type { SettingsInput } from "../types";

const SETTINGS_KEY = ["settings"] as const;
const AGENCY_KEY = ["agency"] as const;

export function useSettings() {
  return useQuery({ queryKey: SETTINGS_KEY, queryFn: settingsApi.get });
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SettingsInput) => settingsApi.update(input),
    onSuccess: async (settings) => {
      queryClient.setQueryData(SETTINGS_KEY, settings);
      await queryClient.invalidateQueries({ queryKey: AGENCY_KEY });
    },
  });
}

/** The agency name for the top bar; staff only (agency-settings.md §1). */
export function useAgency(enabled: boolean) {
  return useQuery({
    queryKey: AGENCY_KEY,
    queryFn: settingsApi.agency,
    enabled,
    staleTime: 5 * 60_000,
  });
}
