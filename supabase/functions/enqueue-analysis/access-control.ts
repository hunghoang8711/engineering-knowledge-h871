// Shared, side-effect-free access-control helpers for enqueue-analysis.
// Keep the origin allowlist exact: CORS is not an authentication mechanism.
const allowedOrigins = new Set([
  "https://hunghoang8711.github.io",
  "https://engineering-knowledge-h871.hunghoang87121.workers.dev",
]);

export function isAllowedOrigin(origin: string | null): boolean {
  // Requests without an Origin header are non-browser/server-to-server calls.
  return origin === null || allowedOrigins.has(origin);
}

export function getCorsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (origin !== null && allowedOrigins.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

// Migration 0013 intentionally treats missing lifecycle rows as active for
// backward compatibility with legacy email-based accounts.
export function isAccountActive(status: string | null | undefined): boolean {
  return status === null || status === undefined || status === "active";
}
