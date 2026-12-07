// src/utils/authCookies.ts
// Centralized cookie naming and security flag resolution across auth, CSRF, and Socket.IO.
// On localhost/127.0.0.1 with an explicit port, scopes cookie names by port so multiple local
// store previews (e.g. :5011 and :5012) can stay logged in side-by-side without overwriting
// each other's cookies. Production domains keep standard cookie names.

import { CookieOptions, Request } from "express";

export interface AuthCookieNames {
  jwt: string;
  refreshToken: string;
  csrfToken: string;
  resetToken: string;
}

export const getLocalhostPortSuffix = (hostHeader?: string | null): string => {
  if (!hostHeader) return "";
  const match = String(hostHeader).trim().match(/^(?:localhost|127\.0\.0\.1):(\d+)$/i);
  return match ? `_${match[1]}` : "";
};

export const getAuthCookieNames = (reqOrHost?: Request | string | null): AuthCookieNames => {
  const host =
    typeof reqOrHost === "string"
      ? reqOrHost
      : reqOrHost?.headers?.host || "";
  const suffix = getLocalhostPortSuffix(host);
  return {
    jwt: `jwt${suffix}`,
    refreshToken: `refreshToken${suffix}`,
    csrfToken: `csrfToken${suffix}`,
    resetToken: `reset_token${suffix}`,
  };
};

export const readRequestCookies = (req: Request) => {
  const names = getAuthCookieNames(req);
  const cookies = (req.cookies || {}) as Record<string, string | undefined>;
  return {
    names,
    jwt: cookies[names.jwt],
    refreshToken: cookies[names.refreshToken],
    csrfToken: cookies[names.csrfToken],
    resetToken: cookies[names.resetToken],
  };
};

export const parseCookieFromHeader = (
  cookieHeader: string,
  cookieName: string,
): string | undefined => {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq > 0 && trimmed.slice(0, eq).trim() === cookieName) {
      try {
        return decodeURIComponent(trimmed.slice(eq + 1).trim());
      } catch {
        return trimmed.slice(eq + 1).trim();
      }
    }
  }
  return undefined;
};

/**
 * Derives SameSite and Secure flags from the actual incoming request rather than NODE_ENV alone.
 * Prevents browsers from silently dropping Secure/SameSite=None cookies on plain HTTP servers
 * and uses SameSite=Lax on same-origin HTTPS to prevent third-party cookie blocking.
 */
export const buildCookieOptions = (
  req?: Request,
  httpOnly: boolean = true,
): CookieOptions => {
  const forwardedProto = String(req?.headers?.["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const isHttps = Boolean(req?.secure || forwardedProto === "https");

  let isCrossOrigin = false;
  const originHeader = req?.headers?.origin;
  const hostHeader = req?.headers?.host;
  if (originHeader && hostHeader) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      isCrossOrigin = originHost !== String(hostHeader).toLowerCase();
    } catch {
      isCrossOrigin = false;
    }
  }

  const useNone = isHttps && isCrossOrigin;
  return {
    httpOnly,
    sameSite: useNone ? "none" : "lax",
    secure: isHttps,
    path: "/",
  };
};
