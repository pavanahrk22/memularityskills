import dns from "node:dns/promises";
import net from "node:net";

export interface DnsAddress {
  address: string;
  family: number;
}

export type DnsLookupFn = (hostname: string) => Promise<DnsAddress[]>;

const defaultDnsLookup: DnsLookupFn = async (hostname: string) => {
  return dns.lookup(hostname, { all: true });
};

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map((p) => Number.parseInt(p, 10));
  return (
    ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0
  );
}

function inCidr4(ipInt: number, base: string, prefixLen: number): boolean {
  const baseInt = ipv4ToInt(base);
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

/**
 * Returns true if the IP (IPv4 or IPv6) is loopback, private, link-local,
 * carrier-grade NAT, multicast, unspecified, or IPv4-mapped private.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  const version = net.isIP(ip);
  if (version === 0) return true; // Fail closed on unparseable IP

  if (version === 4) {
    const ipInt = ipv4ToInt(ip);
    return (
      inCidr4(ipInt, "0.0.0.0", 8) || // Current network
      inCidr4(ipInt, "10.0.0.0", 8) || // RFC1918
      inCidr4(ipInt, "100.64.0.0", 10) || // CGNAT
      inCidr4(ipInt, "127.0.0.0", 8) || // Loopback
      inCidr4(ipInt, "169.254.0.0", 16) || // Link-local / Cloud metadata
      inCidr4(ipInt, "172.16.0.0", 12) || // RFC1918
      inCidr4(ipInt, "192.0.0.0", 24) || // IETF protocol
      inCidr4(ipInt, "192.0.2.0", 24) || // TEST-NET-1
      inCidr4(ipInt, "192.168.0.0", 16) || // RFC1918
      inCidr4(ipInt, "198.18.0.0", 15) || // Benchmarking
      inCidr4(ipInt, "198.51.100.0", 24) || // TEST-NET-2
      inCidr4(ipInt, "203.0.113.0", 24) || // TEST-NET-3
      inCidr4(ipInt, "224.0.0.0", 4) || // Multicast
      inCidr4(ipInt, "240.0.0.0", 4) // Reserved / Broadcast
    );
  }

  // IPv6 checks
  if (ip === "::" || ip === "::1") return true;
  if (ip.startsWith("::ffff:")) {
    const mappedV4 = ip.slice("::ffff:".length);
    if (net.isIP(mappedV4) === 4) {
      return isPrivateOrReservedIp(mappedV4);
    }
    return true;
  }
  // Unique local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
  if (/^(fc|fd|fe[89ab]|ff)/.test(ip)) return true;

  return false;
}

export class SsrfValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfValidationError";
  }
}

/**
 * Validates that a URL is HTTPS, has no embedded credentials, does not target
 * localhost or private/reserved IPs, and resolves via DNS strictly to public IPs.
 */
export async function assertSafeExternalUrl(
  rawUrl: string,
  lookup: DnsLookupFn = defaultDnsLookup
): Promise<{ url: URL; resolvedIps: string[] }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new SsrfValidationError("Invalid URL format.");
  }

  if (parsed.protocol !== "https:") {
    throw new SsrfValidationError("Only HTTPS URLs are permitted.");
  }

  if (parsed.username || parsed.password) {
    throw new SsrfValidationError("URLs with embedded credentials are rejected.");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".localhost")
  ) {
    throw new SsrfValidationError("Local and internal hostnames are blocked.");
  }

  // If hostname is an IP literal, validate it directly
  const strippedHost = hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(strippedHost) !== 0) {
    if (isPrivateOrReservedIp(strippedHost)) {
      throw new SsrfValidationError("Private or reserved IP addresses are blocked.");
    }
    return { url: parsed, resolvedIps: [strippedHost] };
  }

  // Resolve DNS and verify every returned address is public
  let addresses: DnsAddress[];
  try {
    addresses = await lookup(hostname);
  } catch {
    throw new SsrfValidationError("Unable to resolve external hostname.");
  }

  if (!addresses || addresses.length === 0) {
    throw new SsrfValidationError("Hostname resolved to no addresses.");
  }

  const resolvedIps: string[] = [];
  for (const addr of addresses) {
    if (isPrivateOrReservedIp(addr.address)) {
      throw new SsrfValidationError(
        "Hostname resolved to a private, loopback, or link-local IP address."
      );
    }
    resolvedIps.push(addr.address);
  }

  return { url: parsed, resolvedIps };
}

export interface SafeFetchOptions {
  maxRedirects?: number;
  timeoutMs?: number;
  maxBytes?: number;
  lookup?: DnsLookupFn;
  fetchImpl?: typeof fetch;
}

/**
 * Fetches an external HTTPS resource with manual redirect handling,
 * re-validating DNS and IP safety on every hop, and enforcing size/time limits.
 */
export async function safeFetchExternal(
  rawUrl: string,
  options: SafeFetchOptions = {}
): Promise<{ finalUrl: string; status: number; contentType: string | null; body: Buffer }> {
  const maxRedirects = options.maxRedirects ?? 3;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  const lookup = options.lookup ?? defaultDnsLookup;
  const fetchFn = options.fetchImpl ?? fetch;

  let currentUrl = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertSafeExternalUrl(currentUrl, lookup);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await fetchFn(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "MemularitySkills-Fetcher/1.0",
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.get("location")
    ) {
      if (hop === maxRedirects) {
        throw new SsrfValidationError("Too many redirects.");
      }
      const nextLocation = response.headers.get("location")!;
      currentUrl = new URL(nextLocation, currentUrl).toString();
      continue;
    }

    const contentLength = response.headers.get("content-length");
    if (contentLength && Number.parseInt(contentLength, 10) > maxBytes) {
      throw new SsrfValidationError("External response exceeds size limit.");
    }

    const arrayBuf = await response.arrayBuffer();
    if (arrayBuf.byteLength > maxBytes) {
      throw new SsrfValidationError("External response exceeds size limit.");
    }

    return {
      finalUrl: currentUrl,
      status: response.status,
      contentType: response.headers.get("content-type"),
      body: Buffer.from(arrayBuf),
    };
  }

  throw new SsrfValidationError("Exceeded maximum redirect hops.");
}
