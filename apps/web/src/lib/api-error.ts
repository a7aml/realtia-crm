export interface ApiErrorDetail {
  field: string;
  message: string;
}

/** Error codes produced on the client (no API response). */
export const CLIENT_ERROR_CODES = {
  network: "CLIENT_NETWORK_ERROR",
  unexpected: "CLIENT_UNEXPECTED_RESPONSE",
} as const;

/** An API error in the shared shape (see docs/errors.md). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | undefined;
  readonly details: ApiErrorDetail[];

  constructor(options: {
    status: number;
    code: string;
    message: string;
    requestId?: string;
    details?: ApiErrorDetail[];
  }) {
    super(options.message);
    this.name = "ApiError";
    this.status = options.status;
    this.code = options.code;
    this.requestId = options.requestId;
    this.details = options.details ?? [];
  }
}

interface ErrorBody {
  code?: unknown;
  message?: unknown;
  requestId?: unknown;
  details?: unknown;
}

/** Builds an ApiError from a failed response, whatever its body looks like. */
export async function toApiError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => ({}))) as ErrorBody;
  return new ApiError({
    status: response.status,
    code:
      typeof body.code === "string" ? body.code : CLIENT_ERROR_CODES.unexpected,
    message:
      typeof body.message === "string" ? body.message : response.statusText,
    requestId: typeof body.requestId === "string" ? body.requestId : undefined,
    details: Array.isArray(body.details)
      ? (body.details as ApiErrorDetail[])
      : [],
  });
}
