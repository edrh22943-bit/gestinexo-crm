import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertPublicApiKey,
  assertSecretApiKey,
  assertSupabaseUrl,
  assertSupabaseUrlReachable,
  getPublicSupabaseEnv,
  getServiceRoleKey,
  parseSupabaseProjectRef,
} from "./env";

const KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_SECRET_KEY",
  "SUPABASE_PROJECT_REF",
] as const;

afterEach(() => {
  for (const key of KEYS) {
    delete process.env[key];
  }
});

describe("supabase env accessors", () => {
  it("reads public env when present", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL =
      "https://zmjszyfxitcdoxdmvtwh.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";

    expect(getPublicSupabaseEnv()).toEqual({
      url: "https://zmjszyfxitcdoxdmvtwh.supabase.co",
      anonKey: "anon-key",
      projectRef: "zmjszyfxitcdoxdmvtwh",
    });
  });

  it("accepts publishable key alias and sb_publishable_ format", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL =
      "https://zmjszyfxitcdoxdmvtwh.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY =
      "sb_publishable_test_value";

    expect(getPublicSupabaseEnv().anonKey).toBe("sb_publishable_test_value");
  });

  it("accepts secret key alias and sb_secret_ format", () => {
    process.env.SUPABASE_SECRET_KEY = "sb_secret_test_value";
    expect(getServiceRoleKey()).toBe("sb_secret_test_value");
  });

  it("trims whitespace and strips trailing slash from URL", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL =
      "  https://zmjszyfxitcdoxdmvtwh.supabase.co/  ";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "  anon-key  ";

    expect(getPublicSupabaseEnv()).toEqual({
      url: "https://zmjszyfxitcdoxdmvtwh.supabase.co",
      anonKey: "anon-key",
      projectRef: "zmjszyfxitcdoxdmvtwh",
    });
  });

  it("throws if public env is missing", () => {
    expect(() => getPublicSupabaseEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });

  it("throws if URL is not a valid http(s) URL", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "not-a-url";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
    expect(() => getPublicSupabaseEnv()).toThrow(/Invalid Supabase URL/);
  });

  it("rejects typo project refs that are not 20 chars", () => {
    // Missing letters vs zmjszyfxitcdoxdmvtwh (20) → DNS/fetch failed in practice.
    expect(() =>
      assertSupabaseUrl("https://zmjszyfxcdoxdmvtwh.supabase.co"),
    ).toThrow(/Suspicious Supabase project ref/);
  });

  it("keeps ref-length typos hard even via reachability helper", async () => {
    await expect(
      assertSupabaseUrlReachable("https://zmjszyfxcdoxdmvtwh.supabase.co"),
    ).rejects.toThrow(/Suspicious Supabase project ref/);
  });

  it("does not block on dns.lookup ENOTFOUND (soft warning)", async () => {
    const enotfound = Object.assign(new Error("getaddrinfo ENOTFOUND"), {
      code: "ENOTFOUND",
    });
    vi.doMock("node:dns/promises", () => ({
      lookup: vi.fn().mockRejectedValue(enotfound),
    }));
    vi.doMock("node:dns", () => ({
      setDefaultResultOrder: vi.fn(),
    }));

    // Re-import after mocks so dynamic import() inside the helper sees them.
    vi.resetModules();
    const { assertSupabaseUrlReachable: probe } = await import("./env");
    const result = await probe(
      "https://zmjszyfxitcdoxdmvtwh.supabase.co",
    );

    expect(result.ok).toBe(true);
    expect(result.dnsWarning).toMatch(/soft-failed/);
    expect(result.dnsWarning).toMatch(/ENOTFOUND/);
    expect(result.projectRef).toBe("zmjszyfxitcdoxdmvtwh");

    vi.doUnmock("node:dns/promises");
    vi.doUnmock("node:dns");
    vi.resetModules();
  });

  it("rejects URL that does not match SUPABASE_PROJECT_REF", () => {
    process.env.SUPABASE_PROJECT_REF = "zmjszyfxitcdoxdmvtwh";
    expect(() =>
      assertSupabaseUrl("https://aaaaaaaaaaaaaaaaaaaa.supabase.co"),
    ).toThrow(/does not match SUPABASE_PROJECT_REF/);
  });

  it("parses hosted project ref", () => {
    expect(
      parseSupabaseProjectRef("https://zmjszyfxitcdoxdmvtwh.supabase.co"),
    ).toBe("zmjszyfxitcdoxdmvtwh");
  });

  it("rejects secret key in public env", () => {
    expect(() =>
      assertPublicApiKey("sb_secret_oops", "NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    ).toThrow(/secret key/);
  });

  it("rejects publishable key as service role", () => {
    expect(() =>
      assertSecretApiKey("sb_publishable_oops", "SUPABASE_SERVICE_ROLE_KEY"),
    ).toThrow(/publishable key/);
  });

  it("reads service role key only from server env", () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role";
    expect(getServiceRoleKey()).toBe("service-role");
  });

  it("throws if service role key is missing", () => {
    expect(() => getServiceRoleKey()).toThrow(
      /SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY/,
    );
  });
});
