import { NextRequest, NextResponse } from "next/server";

const ALLOWED_LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

function getPermittedHosts(): Set<string> {
  const custom = process.env.ALLOWED_HOSTS?.trim();
  if (!custom) return ALLOWED_LOCAL_HOSTNAMES;
  const merged = new Set(ALLOWED_LOCAL_HOSTNAMES);
  for (const h of custom.split(",")) {
    const clean = h.trim().toLowerCase();
    if (clean) merged.add(clean);
  }
  return merged;
}

export function isAllowedLocalHostHeader(hostHeader: string | null): boolean {
  if (!hostHeader) return false;
  const trimmed = hostHeader.trim().toLowerCase();
  if (!trimmed) return false;

  const allowed = getPermittedHosts();

  // Handle bracketed IPv6 ([::1]:3000) or host:port
  let hostname = trimmed;
  if (trimmed.startsWith("[")) {
    const closeIdx = trimmed.indexOf("]");
    if (closeIdx === -1) return false;
    hostname = trimmed.slice(0, closeIdx + 1);
    const rest = trimmed.slice(closeIdx + 1);
    if (rest && !/^:\d{1,5}$/.test(rest)) return false;
  } else {
    const parts = trimmed.split(":");
    if (parts.length > 2) return false;
    hostname = parts[0] ?? "";
    if (parts[1] !== undefined && !/^\d{1,5}$/.test(parts[1])) return false;
  }

  return allowed.has(hostname);
}

export function proxy(request: NextRequest) {
  const host = request.headers.get("host");
  if (!isAllowedLocalHostHeader(host)) {
    return new NextResponse("Forbidden: invalid Host header", { status: 403 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
