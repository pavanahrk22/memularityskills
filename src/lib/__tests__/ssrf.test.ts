import { describe, expect, it } from "vitest";
import {
  assertSafeExternalUrl,
  isPrivateOrReservedIp,
  safeFetchExternal,
  SsrfValidationError,
} from "../ssrf";

describe("isPrivateOrReservedIp", () => {
  it("blocks private, loopback, link-local, and metadata IPv4/IPv6 addresses", () => {
    const blocked = [
      "127.0.0.1",
      "10.0.0.1",
      "172.16.5.4",
      "192.168.1.10",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "::ffff:169.254.169.254",
    ];
    for (const ip of blocked) {
      expect(isPrivateOrReservedIp(ip)).toBe(true);
    }
  });

  it("allows public IPv4 and IPv6 addresses", () => {
    expect(isPrivateOrReservedIp("93.184.216.34")).toBe(false);
    expect(isPrivateOrReservedIp("140.82.121.4")).toBe(false);
    expect(isPrivateOrReservedIp("2606:4700:4700::1111")).toBe(false);
  });
});

describe("assertSafeExternalUrl", () => {
  it("allows HTTPS URL resolving to public IP", async () => {
    const res = await assertSafeExternalUrl(
      "https://github.com/example/skill",
      async () => [{ address: "140.82.121.4", family: 4 }]
    );
    expect(res.resolvedIps).toEqual(["140.82.121.4"]);
  });

  it("blocks HTTP, embedded credentials, and hostnames resolving to private IPs", async () => {
    await expect(
      assertSafeExternalUrl("http://github.com/example/skill")
    ).rejects.toThrow(SsrfValidationError);

    await expect(
      assertSafeExternalUrl("https://user:pass@github.com/example/skill")
    ).rejects.toThrow(SsrfValidationError);

    await expect(
      assertSafeExternalUrl("https://rebind.example.com/skill", async () => [
        { address: "140.82.121.4", family: 4 },
        { address: "10.0.0.2", family: 4 },
      ])
    ).rejects.toThrow(SsrfValidationError);
  });
});

describe("safeFetchExternal", () => {
  it("blocks redirects to private/internal hosts", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://internal.example.com/secret" },
      });

    const lookup = async (host: string) => {
      if (host === "public.example.com") {
        return [{ address: "93.184.216.34", family: 4 }];
      }
      return [{ address: "169.254.169.254", family: 4 }];
    };

    await expect(
      safeFetchExternal("https://public.example.com/skill", {
        lookup,
        fetchImpl: mockFetch,
      })
    ).rejects.toThrow(SsrfValidationError);
  });
});
