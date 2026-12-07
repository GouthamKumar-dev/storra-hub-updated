// Reads the non-httpOnly `csrfToken` cookie the backend sets on every response
// (see backend/src/middleware/csrf.middleware.ts) so it can be echoed back as the
// X-CSRF-Token header on mutating requests — the standard double-submit-cookie pattern.
export const getCsrfCookieName = (): string => {
  if (typeof window !== "undefined") {
    const { hostname, port } = window.location;
    if ((hostname === "localhost" || hostname === "127.0.0.1") && port) {
      return `csrfToken_${port}`;
    }
  }
  return "csrfToken";
};

export const getCsrfToken = (): string | null => {
  const names = [getCsrfCookieName()];
  if (import.meta.env.DEV && (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")) {
    // Vite forwards API requests to the backend with its host header, so the
    // backend scopes its cookies to port 5000 instead of the Vite port.
    names.unshift("csrfToken_5000");
  }
  for (const name of names) {
    const cookieName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${cookieName}=([^;]+)`));
    if (match) return decodeURIComponent(match[1]);
  }
  return null;
};
