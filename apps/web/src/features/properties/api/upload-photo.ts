import type { UploadTicket } from "../types";

/** Same rules as the API (docs/business/storage.md §2), checked early for UX. */
export const ACCEPTED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

export class PhotoUploadError extends Error {}

/** Why a file can't be uploaded, or null when it can. */
export function photoProblem(file: File): string | null {
  if (!ACCEPTED_PHOTO_TYPES.includes(file.type)) {
    return `${file.name}: only JPG, PNG and WebP photos are allowed.`;
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return `${file.name}: photos can be at most 10 MB.`;
  }
  return null;
}

/**
 * Sends the file straight to storage with the API's signed ticket; the
 * file never passes through our API (storage.md §2). The API confirms it
 * afterwards and checks the stored file again.
 */
export async function uploadToStorage(
  ticket: UploadTicket,
  file: File,
): Promise<void> {
  const form = new FormData();
  for (const [name, value] of Object.entries(ticket.fields)) {
    form.append(name, value);
  }
  form.append("file", file);
  let response: Response;
  try {
    response = await fetch(ticket.uploadUrl, { method: "POST", body: form });
  } catch {
    throw new PhotoUploadError(
      `${file.name} could not be uploaded. Check your connection and try again.`,
    );
  }
  if (!response.ok) {
    throw new PhotoUploadError(
      `${file.name} was refused by the photo service. Check the file and try again.`,
    );
  }
}
