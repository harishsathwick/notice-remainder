import { NextRequest, NextResponse } from "next/server";

const STATIC_EXT_REGEX = /\.(?:ico|png|jpg|jpeg|gif|svg|webp|css|js|mjs|map|woff|woff2|ttf|eot)$/i;

// In-memory sliding window rate-limiter for basic abuse/DoS protection
const ipRequestCounts = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 10_000; // 10 seconds
const MAX_REQUESTS_PER_WINDOW = 250; // max 250 requests per 10s per IP
const MAX_AUTH_REQUESTS_PER_WINDOW = 35; // max 35 login requests per 10s per IP

if (typeof setInterval !== "undefined") {
  setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of ipRequestCounts.entries()) {
      if (entry.resetAt <= now) {
        ipRequestCounts.delete(ip);
      }
    }
  }, 30_000);
}

function decodeBase64Url(input: string): string {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  return atob(padded);
}

async function verifySessionJwtEdge(token: string): Promise<boolean> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const [b64Header, b64Payload, b64Sig] = parts;

    const payloadJson = decodeBase64Url(b64Payload);
    const payload = JSON.parse(payloadJson) as { exp?: number; userId?: string };
    if (!payload.userId || !payload.exp) return false;

    const now = Math.floor(Date.now() / 1000);
    if (payload.exp < now) return false;

    const secret =
      process.env.JWT_SECRET ||
      (process.env.STRICT_SECRETS === "true" && process.env.NODE_ENV === "production"
        ? ""
        : "wac_engine_jwt_signing_secret_super_long_32chars");

    if (!secret) return false;

    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const sigBuf = await crypto.subtle.sign("HMAC", key, encoder.encode(`${b64Header}.${b64Payload}`));
    const expectedB64 = btoa(String.fromCharCode(...new Uint8Array(sigBuf)))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

    if (expectedB64.length !== b64Sig.length) return false;
    let diff = 0;
    for (let i = 0; i < expectedB64.length; i++) {
      diff |= expectedB64.charCodeAt(i) ^ b64Sig.charCodeAt(i);
    }
    return diff === 0;
  } catch {
    return false;
  }
}

function applySecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-XSS-Protection", "1; mode=block");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

  if (process.env.NODE_ENV === "production") {
    res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  }

  return res;
}

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  // 1. Static assets and internal next requests
  if (
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    STATIC_EXT_REGEX.test(pathname)
  ) {
    return NextResponse.next();
  }

  // 2. Attack Mitigation: Path Traversal, Null Bytes & Malformed Requests
  const fullPath = decodeURI(pathname + search);
  if (
    fullPath.includes("/..") ||
    fullPath.includes("../") ||
    fullPath.includes("%00") ||
    fullPath.includes("\0") ||
    (fullPath.includes("//") && !fullPath.includes("://"))
  ) {
    return applySecurityHeaders(
      new NextResponse(
        JSON.stringify({
          success: false,
          error: { code: "BAD_REQUEST", message: "Potential malformed or path traversal request blocked." },
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      )
    );
  }

  // 3. Anti-Abuse Rate-Limiting per IP
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "127.0.0.1";

  const now = Date.now();
  let ipEntry = ipRequestCounts.get(ip);
  if (!ipEntry || ipEntry.resetAt <= now) {
    ipEntry = { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS };
    ipRequestCounts.set(ip, ipEntry);
  } else {
    ipEntry.count += 1;
  }

  const isAuthEndpoint = pathname === "/api/auth/login";
  const limit = isAuthEndpoint ? MAX_AUTH_REQUESTS_PER_WINDOW : MAX_REQUESTS_PER_WINDOW;

  if (ipEntry.count > limit) {
    const retryAfter = Math.ceil((ipEntry.resetAt - now) / 1000);
    return applySecurityHeaders(
      new NextResponse(
        JSON.stringify({
          success: false,
          error: {
            code: "RATE_LIMIT_EXCEEDED",
            message: "Too many requests. Please slow down.",
            retryAfterSeconds: retryAfter,
          },
        }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": String(retryAfter),
          },
        }
      )
    );
  }

  // 4. Perimeter Check for Runner API (/api/runner/*)
  if (pathname.startsWith("/api/runner/")) {
    const authHeader = req.headers.get("authorization");
    const runnerSecret = req.headers.get("x-runner-secret");
    const apiKey = req.headers.get("x-api-key");
    const querySecret = req.nextUrl.searchParams.get("secret");

    const hasAnyCredential = Boolean(
      (authHeader && authHeader.startsWith("Bearer ")) ||
      runnerSecret ||
      apiKey ||
      querySecret
    );

    if (!hasAnyCredential) {
      return applySecurityHeaders(
        new NextResponse(
          JSON.stringify({
            success: false,
            error: {
              code: "UNAUTHORIZED",
              message: "Authentication required. Provide API key or secret via Bearer token, x-runner-secret, or x-api-key header.",
            },
          }),
          {
            status: 401,
            headers: { "Content-Type": "application/json" },
          }
        )
      );
    }
  }

  // 5. Verify Session JWT signature and expiration
  const sessionToken = req.cookies.get("session_token")?.value;
  const hasSession = sessionToken ? await verifySessionJwtEdge(sessionToken) : false;

  // If user visits /login while having valid session, redirect to /overview
  if (pathname === "/login" && hasSession) {
    return NextResponse.redirect(new URL("/overview", req.url));
  }

  // If visiting dashboard pages without valid session, redirect to /login
  if (!pathname.startsWith("/api/") && !pathname.startsWith("/webhooks/")) {
    if (!hasSession && pathname !== "/login") {
      const loginUrl = new URL("/login", req.url);
      if (pathname !== "/") {
        loginUrl.searchParams.set("redirect", pathname);
      }
      return NextResponse.redirect(loginUrl);
    }
  }

  const response = NextResponse.next();
  return applySecurityHeaders(response);
}

export const config = {
  matcher: [
    "/((?!webhooks/whatsapp|api/webhook|_next/static|_next/image|favicon.ico).*)",
  ],
};
