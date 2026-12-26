import { afterEach, describe, expect, it } from "vitest";
import {
  FIXTURE_APP_SECRET,
  FIXTURE_VERIFY_TOKEN,
  inboundTextWebhookFixture,
} from "@/lib/whatsapp/fixtures";
import { GET, POST } from "./route";

const ORIGINAL = {
  verify: process.env.WHATSAPP_VERIFY_TOKEN,
  secret: process.env.WHATSAPP_APP_SECRET,
};

afterEach(() => {
  if (ORIGINAL.verify === undefined) delete process.env.WHATSAPP_VERIFY_TOKEN;
  else process.env.WHATSAPP_VERIFY_TOKEN = ORIGINAL.verify;
  if (ORIGINAL.secret === undefined) delete process.env.WHATSAPP_APP_SECRET;
  else process.env.WHATSAPP_APP_SECRET = ORIGINAL.secret;
});

describe("GET /api/webhooks/whatsapp", () => {
  it("echoes hub.challenge for a valid verify token fixture", async () => {
    process.env.WHATSAPP_VERIFY_TOKEN = FIXTURE_VERIFY_TOKEN;
    const response = await GET(
      new Request(
        `http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${FIXTURE_VERIFY_TOKEN}&hub.challenge=998877`,
      ),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("998877");
  });
});

describe("POST /api/webhooks/whatsapp", () => {
  it("returns 401 when the fixture signature is wrong", async () => {
    process.env.WHATSAPP_APP_SECRET = FIXTURE_APP_SECRET;
    const response = await POST(
      new Request("http://localhost/api/webhooks/whatsapp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-hub-signature-256": "sha256=00",
        },
        body: JSON.stringify(inboundTextWebhookFixture),
      }),
    );
    expect(response.status).toBe(401);
  });
});
