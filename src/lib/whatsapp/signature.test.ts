import { describe, expect, it } from "vitest";
import { FIXTURE_APP_SECRET } from "./fixtures";
import { computeHubSignature256, verifyHubSignature256 } from "./signature";

describe("X-Hub-Signature-256", () => {
  const rawBody = '{"object":"whatsapp_business_account"}';

  it("accepts a matching signature", () => {
    const header = computeHubSignature256(rawBody, FIXTURE_APP_SECRET);
    expect(
      verifyHubSignature256({
        rawBody,
        signatureHeader: header,
        appSecret: FIXTURE_APP_SECRET,
      }),
    ).toBe(true);
  });

  it("rejects a tampered body", () => {
    const header = computeHubSignature256(rawBody, FIXTURE_APP_SECRET);
    expect(
      verifyHubSignature256({
        rawBody: '{"object":"tampered"}',
        signatureHeader: header,
        appSecret: FIXTURE_APP_SECRET,
      }),
    ).toBe(false);
  });

  it("skips validation when the secret is absent", () => {
    expect(
      verifyHubSignature256({
        rawBody,
        signatureHeader: null,
        appSecret: null,
      }),
    ).toBe(true);
  });
});
