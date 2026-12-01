import { apiRequest } from "@/lib/api-client";
import type {
  DocumentListQuery,
  DocumentPage,
  DocumentPerson,
  DocumentType,
  RecordDocument,
  RecordType,
} from "../types";

const BASE = "/documents";

function queryString(query: DocumentListQuery): string {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.record) {
    params.set("recordType", query.record.type);
    params.set("recordId", query.record.id);
  } else if (query.recordType && query.recordType !== "ALL") {
    params.set("recordType", query.recordType);
  }
  if (query.type && query.type !== "ALL") params.set("type", query.type);
  if (query.search?.trim()) params.set("search", query.search.trim());
  if (query.agentId) params.set("agentId", query.agentId);
  if (query.uploadedById) params.set("uploadedById", query.uploadedById);
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  if (query.deleted) params.set("deleted", "true");
  return params.toString();
}

export const documentsApi = {
  list: (query: DocumentListQuery) =>
    apiRequest<DocumentPage>(`${BASE}?${queryString(query)}`),

  uploaders: () => apiRequest<DocumentPerson[]>(`${BASE}/uploaders`),

  upload: (input: {
    file: File;
    type: DocumentType;
    recordType: RecordType;
    recordId: string;
  }) => {
    const form = new FormData();
    form.append("type", input.type);
    form.append("recordType", input.recordType);
    form.append("recordId", input.recordId);
    form.append("file", input.file);
    return apiRequest<RecordDocument>(BASE, { method: "POST", body: form });
  },

  downloadLink: (id: string) =>
    apiRequest<{ url: string; expiresAt: string }>(`${BASE}/${id}/download`),

  update: (id: string, input: { fileName?: string; type?: DocumentType }) =>
    apiRequest<RecordDocument>(`${BASE}/${id}`, {
      method: "PATCH",
      body: input,
    }),

  remove: (id: string) =>
    apiRequest<void>(`${BASE}/${id}`, { method: "DELETE" }),

  restore: (id: string) =>
    apiRequest<RecordDocument>(`${BASE}/${id}/restore`, { method: "POST" }),
};
