import { apiRequest } from "@/lib/api-client";
import type { PropertyStatus } from "@/lib/status-colors";
import type {
  PropertyDetail,
  PropertyInput,
  PropertyList,
  PropertyListQuery,
  UploadTicket,
} from "../types";

const BASE = "/properties";

/** Query values that mean "no filter" are left out. */
function toSearchParams(query: PropertyListQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
    sort: query.sort,
    order: query.order,
    listing: query.listing,
  });
  const optional: [string, string][] = [
    ["search", query.search.trim()],
    ["status", query.status],
    ["listingType", query.listingType],
    ["propertyType", query.propertyType],
    ["minPrice", query.minPrice.trim()],
    ["maxPrice", query.maxPrice.trim()],
    ["district", query.district],
    ["minBedrooms", query.minBedrooms],
    ["agentId", query.agentId],
  ];
  for (const [name, value] of optional) {
    if (value && value !== "ALL") params.set(name, value);
  }
  return params.toString();
}

const photos = (id: string) => `${BASE}/${id}/photos`;

/** The API scopes every call to what the signed-in user may see. */
export const propertiesApi = {
  list: (query: PropertyListQuery) =>
    apiRequest<PropertyList>(`${BASE}?${toSearchParams(query)}`),

  districts: () => apiRequest<{ districts: string[] }>(`${BASE}/districts`),

  get: (id: string) => apiRequest<PropertyDetail>(`${BASE}/${id}`),

  create: (input: PropertyInput) =>
    apiRequest<PropertyDetail>(BASE, { method: "POST", body: input }),

  update: (id: string, input: Partial<PropertyInput>) =>
    apiRequest<PropertyDetail>(`${BASE}/${id}`, {
      method: "PATCH",
      body: input,
    }),

  changeStatus: (id: string, status: PropertyStatus) =>
    apiRequest<PropertyDetail>(`${BASE}/${id}/status`, {
      method: "POST",
      body: { status },
    }),

  remove: (id: string) =>
    apiRequest<void>(`${BASE}/${id}`, { method: "DELETE" }),

  uploadTicket: (id: string) =>
    apiRequest<UploadTicket>(`${photos(id)}/upload-signature`, {
      method: "POST",
    }),

  confirmPhoto: (id: string, storageKey: string) =>
    apiRequest<PropertyDetail>(photos(id), {
      method: "POST",
      body: { storageKey },
    }),

  reorderPhotos: (id: string, photoIds: string[]) =>
    apiRequest<PropertyDetail>(`${photos(id)}/order`, {
      method: "PATCH",
      body: { photoIds },
    }),

  setCover: (id: string, photoId: string) =>
    apiRequest<PropertyDetail>(`${photos(id)}/${photoId}/cover`, {
      method: "POST",
    }),

  removePhoto: (id: string, photoId: string) =>
    apiRequest<PropertyDetail>(`${photos(id)}/${photoId}`, {
      method: "DELETE",
    }),
};
