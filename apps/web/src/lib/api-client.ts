import { ApiError, CLIENT_ERROR_CODES, toApiError } from "./api-error";

/**
 * The one API client (engineering rules §7). Requests go to /api on this
 * site; the web server forwards them to the API, so auth cookies stay
 * first-party. Tokens live in httpOnly cookies and are never read here.
 */
const API_BASE = "/api";
const CSRF_COOKIE = "realtia_csrf";
const CSRF_HEADER = "x-csrf-token";
const REFRESH_LOCK = "realtia-session-refresh";
const SAFE_METHODS = new Set(["GET", "HEAD"]);
// These answer 401 on purpose (wrong password, expired session); a refresh
// would not help, so they are never retried.
const NO_REFRESH_PATHS = new Set([
  "/auth/sign-in",
  "/auth/admin/sign-in",
  "/auth/sign-up",
  "/auth/refresh",
  "/auth/sign-out",
]);

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

interface RequestOptions {
  method?: Method;
  body?: unknown;
}

function readCookie(name: string): string | undefined {
  return document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

async function getCsrfToken(): Promise<string> {
  const fromCookie = readCookie(CSRF_COOKIE);
  if (fromCookie) {
    return fromCookie;
  }
  const response = await fetch(`${API_BASE}/auth/csrf`, {
    credentials: "same-origin",
  });
  const body = (await response.json()) as { csrfToken: string };
  return body.csrfToken;
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { accept: "application/json" };
  // A file upload (FormData) sets its own multipart content type.
  const isForm = options.body instanceof FormData;
  if (options.body !== undefined && !isForm) {
    headers["content-type"] = "application/json";
  }
  if (!SAFE_METHODS.has(method)) {
    headers[CSRF_HEADER] = await getCsrfToken();
  }
  try {
    return await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: "same-origin",
      body:
        options.body === undefined
          ? undefined
          : isForm
            ? (options.body as FormData)
            : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError({
      status: 0,
      code: CLIENT_ERROR_CODES.network,
      message: "Network request failed",
    });
  }
}

let refreshInFlight: Promise<boolean> | null = null;

/**
 * Refreshes the session once, even when many requests (or tabs) see a 401
 * at the same time. Two parallel refreshes would reuse a rotated token and
 * the API would end every session, so tabs take turns through a Web Lock,
 * and a tab first checks whether another tab already refreshed.
 */
export function refreshSession(): Promise<boolean> {
  refreshInFlight ??= runRefresh().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function runRefresh(): Promise<boolean> {
  const attempt = async () => {
    if ((await send("/auth/me", {})).ok) {
      return true;
    }
    return (await send("/auth/refresh", { method: "POST" })).ok;
  };
  return navigator.locks
    ? navigator.locks.request(REFRESH_LOCK, attempt)
    : attempt();
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  let response = await send(path, options);
  if (
    response.status === 401 &&
    !NO_REFRESH_PATHS.has(path) &&
    (await refreshSession())
  ) {
    response = await send(path, options);
  }
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}
