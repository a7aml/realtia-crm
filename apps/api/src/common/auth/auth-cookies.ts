/**
 * Cookie contract shared by the API and the web app.
 * Paths are the browser-visible paths (the web app forwards /api/* here).
 */
export const AUTH_COOKIES = {
  access: { name: 'realtia_at', path: '/api' },
  // Only sent to the refresh and sign-out endpoints.
  refresh: { name: 'realtia_rt', path: '/api/auth' },
  // Readable by the web app (double-submit CSRF token).
  csrf: { name: 'realtia_csrf', path: '/' },
} as const;

export const CSRF_HEADER = 'x-csrf-token';
