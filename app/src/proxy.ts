import { NextRequest, NextResponse } from "next/server";

const ALLOWED_LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

function sanitizeHostname(raw: string): string | null {
  const clean = raw.trim().toLowerCase();
  if (!clean) return null;
  if (clean.includes("*") || clean.includes("/") || clean.includes(":")) return null;
  if (/[\s\\?#@]/.test(clean)) return null;
  if (!/^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/.test(clean)) return null;
  if (clean.includes("..")) return null;
  return clean;
}

function isValidPort(portStr: string): boolean {
  if (!/^\d{1,5}$/.test(portStr)) return false;
  const port = Number(portStr);
  return port >= 1 && port <= 65535;
}

function getPermittedHosts(): Set<string> {
  const rawSources = [process.env.APP_HOSTNAMES, process.env.ALLOWED_HOSTS];
  const merged = new Set(ALLOWED_LOCAL_HOSTNAMES);
  for (const source of rawSources) {
    const trimmed = source?.trim();
    if (!trimmed) continue;
    for (const h of trimmed.split(",")) {
      const clean = sanitizeHostname(h);
      if (clean) merged.add(clean);
    }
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
    if (rest && (!rest.startsWith(":") || !isValidPort(rest.slice(1)))) return false;
  } else {
    const parts = trimmed.split(":");
    if (parts.length > 2) return false;
    hostname = parts[0] ?? "";
    if (parts[1] !== undefined && !isValidPort(parts[1])) return false;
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
