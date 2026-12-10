import { type ExternalToast, toast as sonnerToast } from "sonner";

/**
 * The app's toast. Same API as sonner's, except that errors stay until the
 * user dismisses them and always show a close button (design rules: toasts
 * auto-dismiss in ~4s; errors stay until dismissed).
 */
export const toast = Object.assign(
  (...args: Parameters<typeof sonnerToast>) => sonnerToast(...args),
  sonnerToast,
  {
    error: (
      message: Parameters<typeof sonnerToast.error>[0],
      data?: ExternalToast,
    ) =>
      sonnerToast.error(message, {
        duration: Number.POSITIVE_INFINITY,
        closeButton: true,
        ...data,
      }),
  },
);
