interface SecurityHeadersOptions {
  isProduction: boolean;
  socketUrl: string;
  /** Images are allowed from this Cloudinary account only. */
  cloudinaryCloudName: string;
}

interface Header {
  key: string;
  value: string;
}

// Listing photos come from Cloudinary's CDN; the browser uploads them
// straight to Cloudinary with a signature from the API (ADR 0008).
const CLOUDINARY_IMAGE_ORIGIN = "https://res.cloudinary.com";
const cloudinaryImages = (cloudName: string) =>
  `${CLOUDINARY_IMAGE_ORIGIN}/${encodeURIComponent(cloudName)}/`;
const CLOUDINARY_UPLOAD_ORIGIN = "https://api.cloudinary.com";

/** The websocket origin matching an http(s) URL, for Socket.io connections. */
function toWebSocketOrigin(url: string): string {
  const { protocol, host } = new URL(url);
  return `${protocol === "https:" ? "wss:" : "ws:"}//${host}`;
}

/**
 * Baseline CSP without nonces (Next.js "Without Nonces" guide).
 * `unsafe-eval` is only needed by the dev server.
 */
function buildContentSecurityPolicy(options: SecurityHeadersOptions): string {
  const { isProduction, socketUrl, cloudinaryCloudName } = options;
  // API calls go to /api on this site ('self'); Socket.io and photo
  // uploads connect out.
  const connectSources = [
    "'self'",
    new URL(socketUrl).origin,
    toWebSocketOrigin(socketUrl),
    CLOUDINARY_UPLOAD_ORIGIN,
  ];
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isProduction ? "" : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${cloudinaryImages(cloudinaryCloudName)}`,
    "font-src 'self'",
    `connect-src ${[...new Set(connectSources)].join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isProduction ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

export function buildSecurityHeaders(
  options: SecurityHeadersOptions,
): Header[] {
  const headers: Header[] = [
    {
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy(options),
    },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      // ADR 0011: voice input for the assistant, on this site only.
      value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=()",
    },
  ];
  if (options.isProduction) {
    headers.push({
      key: "Strict-Transport-Security",
      value: "max-age=31536000; includeSubDomains",
    });
  }
  return headers;
}
