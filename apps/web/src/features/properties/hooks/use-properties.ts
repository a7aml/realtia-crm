"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { PropertyStatus } from "@/lib/status-colors";
import { propertiesApi } from "../api/properties-api";
import type {
  PropertyDetail,
  PropertyInput,
  PropertyListQuery,
} from "../types";

export const PROPERTIES_KEY = "properties";

export function usePropertyList(query: PropertyListQuery) {
  return useQuery({
    queryKey: [PROPERTIES_KEY, "list", query],
    queryFn: () => propertiesApi.list(query),
    // Keeps the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

export function useDistricts() {
  return useQuery({
    queryKey: [PROPERTIES_KEY, "districts"],
    queryFn: propertiesApi.districts,
    select: (data) => data.districts,
  });
}

export function useProperty(id: string) {
  return useQuery({
    queryKey: [PROPERTIES_KEY, "detail", id],
    queryFn: () => propertiesApi.get(id),
  });
}

/**
 * Mutations that return the listing put it straight into the detail cache
 * (the page updates at once) and reload every list.
 */
export function usePropertyMutation<TInput>(
  mutationFn: (input: TInput) => Promise<PropertyDetail | void>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (result) => {
      if (result) {
        queryClient.setQueryData([PROPERTIES_KEY, "detail", result.id], result);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [PROPERTIES_KEY, "list"] }),
        queryClient.invalidateQueries({
          queryKey: [PROPERTIES_KEY, "districts"],
        }),
        // An owner's detail lists their properties.
        queryClient.invalidateQueries({ queryKey: ["owners"] }),
      ]);
    },
  });
}

export const useCreateProperty = () =>
  usePropertyMutation((input: PropertyInput) => propertiesApi.create(input));

export const useUpdateProperty = (id: string) =>
  usePropertyMutation((input: Partial<PropertyInput>) =>
    propertiesApi.update(id, input),
  );

export const useChangePropertyStatus = (id: string) =>
  usePropertyMutation((status: PropertyStatus) =>
    propertiesApi.changeStatus(id, status),
  );

export const useDeleteProperty = () =>
  usePropertyMutation((id: string) => propertiesApi.remove(id));

export const useReorderPhotos = (id: string) =>
  usePropertyMutation((photoIds: string[]) =>
    propertiesApi.reorderPhotos(id, photoIds),
  );

export const useSetCover = (id: string) =>
  usePropertyMutation((photoId: string) => propertiesApi.setCover(id, photoId));

export const useRemovePhoto = (id: string) =>
  usePropertyMutation((photoId: string) =>
    propertiesApi.removePhoto(id, photoId),
  );
