"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { documentsApi } from "../api/documents-api";
import type { DocumentListQuery, DocumentType } from "../types";

const KEY = "documents";

export function useDocumentList(query: DocumentListQuery) {
  return useQuery({
    queryKey: [KEY, "list", query],
    queryFn: () => documentsApi.list(query),
    // Keeps the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });
}

export function useDocumentUploaders() {
  return useQuery({
    queryKey: [KEY, "uploaders"],
    queryFn: documentsApi.uploaders,
  });
}

/** Every write refreshes every documents list (and the uploaders filter). */
function useDocumentWrite<Input, Output>(
  write: (input: Input) => Promise<Output>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [KEY] }),
  });
}

export const useUploadDocument = () => useDocumentWrite(documentsApi.upload);

export const useUpdateDocument = () =>
  useDocumentWrite(
    (input: { id: string; fileName?: string; type?: DocumentType }) =>
      documentsApi.update(input.id, {
        fileName: input.fileName,
        type: input.type,
      }),
  );

export const useDeleteDocument = () => useDocumentWrite(documentsApi.remove);

export const useRestoreDocument = () => useDocumentWrite(documentsApi.restore);
