import { describe, expect, test } from "bun:test";
import {
  isRetryableHttpStatus,
  isRetryableSourceError,
  isAllowedOfficialUrl,
  isPubliclyRoutableAddress,
} from "./opportunitySync";

describe("opportunity source request safety", () => {
  test("allows only HTTPS URLs on the source host allowlist and default port", () => {
    const hosts = ["jobs.example.gov"];
    expect(isAllowedOfficialUrl("https://jobs.example.gov/listings", hosts)).toBe(true);
    expect(isAllowedOfficialUrl("http://jobs.example.gov/listings", hosts)).toBe(false);
    expect(isAllowedOfficialUrl("https://other.example.gov/listings", hosts)).toBe(false);
    expect(isAllowedOfficialUrl("https://jobs.example.gov:8443/listings", hosts)).toBe(false);
    expect(isAllowedOfficialUrl("https://user@jobs.example.gov/listings", hosts)).toBe(false);
    expect(isAllowedOfficialUrl("https://user:password@jobs.example.gov/listings", hosts)).toBe(false);
    expect(isAllowedOfficialUrl("https://jobs.example.gov:443/listings", hosts)).toBe(true);
    expect(isAllowedOfficialUrl("https://127.0.0.1/listings", ["127.0.0.1"])).toBe(false);
    expect(isAllowedOfficialUrl("https://[2606:4700:4700::1111]/listings", ["2606:4700:4700::1111"])).toBe(false);
  });

  test("rejects private, local, link-local, reserved, and multicast addresses", () => {
    for (const address of [
      "0.0.0.0",
      "10.0.0.1",
      "100.64.0.1",
      "127.0.0.1",
      "169.254.169.254",
      "172.16.0.1",
      "192.0.2.1",
      "192.0.0.1",
      "192.31.196.1",
      "192.52.193.1",
      "192.88.99.1",
      "192.168.1.1",
      "192.175.48.1",
      "198.18.0.1",
      "198.19.255.254",
      "198.51.100.1",
      "203.0.113.1",
      "224.0.0.1",
      "255.255.255.255",
      "240.0.0.1",
      "::",
      "::1",
      "::ffff:127.0.0.1",
      "2001:2::1",
      "2001:10::1",
      "2001:30::1",
      "2001:db8::1",
      "2002::1",
      "3fff::1",
      "fc00::1",
      "fe80::1",
      "ff02::1",
    ]) {
      expect(isPubliclyRoutableAddress(address)).toBe(false);
    }
  });

  test("allows public IPv4 and global-unicast IPv6 addresses", () => {
    expect(isPubliclyRoutableAddress("8.8.8.8")).toBe(true);
    expect(isPubliclyRoutableAddress("1.1.1.1")).toBe(true);
    expect(isPubliclyRoutableAddress("2606:4700:4700::1111")).toBe(true);
  });

  test("retries temporary network and service failures but not permanent errors", () => {
    expect(isRetryableSourceError(Object.assign(new Error("Connection reset"), { code: "ECONNRESET" }))).toBe(true);
    expect(isRetryableSourceError(Object.assign(new Error("Connection refused"), { code: "ECONNREFUSED" }))).toBe(true);
    expect(isRetryableSourceError(new Error("Official source request timed out."))).toBe(true);
    expect(isRetryableSourceError(new Error("Official source returned invalid JSON."))).toBe(false);
    expect(isRetryableHttpStatus(429)).toBe(true);
    expect(isRetryableHttpStatus(503)).toBe(true);
    expect(isRetryableHttpStatus(404)).toBe(false);
  });
});
