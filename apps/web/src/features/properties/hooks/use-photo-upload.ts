"use client";

import { useState } from "react";
import { propertiesApi } from "../api/properties-api";
import { photoProblem, uploadToStorage } from "../api/upload-photo";
import { describePropertyError } from "../error-messages";
import type { PropertyDetail } from "../types";
import { usePropertyMutation } from "./use-properties";

interface UploadProgress {
  done: number;
  total: number;
}

/**
 * Uploads photos one at a time: signature from the API → direct upload to
 * storage → confirmation by the API. One bad file does not stop the rest;
 * every problem is reported.
 */
export function usePhotoUpload(propertyId: string) {
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const confirm = usePropertyMutation((storageKey: string) =>
    propertiesApi.confirmPhoto(propertyId, storageKey),
  );

  async function uploadOne(file: File): Promise<PropertyDetail | null> {
    const problem = photoProblem(file);
    if (problem) throw new Error(problem);
    const ticket = await propertiesApi.uploadTicket(propertyId);
    await uploadToStorage(ticket, file);
    return (await confirm.mutateAsync(ticket.storageKey)) ?? null;
  }

  /** Returns the problems found, one per file that failed. */
  async function upload(files: File[]): Promise<string[]> {
    setProblems([]);
    setProgress({ done: 0, total: files.length });
    const found: string[] = [];
    for (const [index, file] of files.entries()) {
      try {
        await uploadOne(file);
      } catch (error) {
        found.push(
          error instanceof Error && !("code" in error)
            ? error.message
            : `${file.name}: ${describePropertyError(error).message}`,
        );
      }
      setProgress({ done: index + 1, total: files.length });
    }
    setProblems(found);
    setProgress(null);
    return found;
  }

  return { upload, progress, problems, isUploading: progress !== null };
}
