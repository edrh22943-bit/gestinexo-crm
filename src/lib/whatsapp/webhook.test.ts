import { afterEach, describe, expect, it, vi } from "vitest";
import { WHATSAPP_ADVISOR_FALLBACK_MESSAGE } from "./constants";
import {
  FIXTURE_APP_SECRET,
  FIXTURE_PHONE_NUMBER_ID,
  FIXTURE_VERIFY_TOKEN,
  inboundStatusWebhookFixture,
  inboundTextWebhookFixture,
} from "./fixtures";
import { MemoryWhatsAppStore } from "./memory-store";
import { computeHubSignature256 } from "./signature";
import {
  handleWhatsAppWebhookGet,
  handleWhatsAppWebhookPost,
} from "./webhook";
import { WHATSAPP_WEBHOOK_LOG_PREFIX } from "./webhook-log";

const configuredEnv = {
  appSecret: FIXTURE_APP_SECRET,
  accessToken: "fixture-access-token",
  verifyToken: FIXTURE_VERIFY_TOKEN,
  phoneNumberId: FIXTURE_PHONE_NUMBER_ID,
};

function signedPost(body: unknown, secret = FIXTURE_APP_SECRET) {
  const rawBody = JSON.stringify(body);
  return {
    rawBody,
    signatureHeader: computeHubSignature256(rawBody, secret),
  };
}

function webhookLogLines(spy: ReturnType<typeof vi.spyOn>): string[] {
  return spy.mock.calls.map((call) => String(call[0] ?? ""));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("WhatsApp webhook GET verify", () => {
  it("returns the challenge when the token matches", () => {
    const result = handleWhatsAppWebhookGet({
      url: `https://example.test/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${FIXTURE_VERIFY_TOKEN}&hub.challenge=1158201444`,
      verifyToken: FIXTURE_VERIFY_TOKEN,
    });
    expect(result.status).toBe(200);
    expect(result.body).toBe("1158201444");
  });

  it("rejects a wrong verify token", () => {
    const result = handleWhatsAppWebhookGet({
      url: "https://example.test/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=1",
      verifyToken: FIXTURE_VERIFY_TOKEN,
    });
    expect(result.status).toBe(403);
  });
});

describe("WhatsApp webhook POST", () => {
  it("rejects an invalid signature when the app secret is set", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    const sendText = vi.fn();
    const result = await handleWhatsAppWebhookPost({
      rawBody: JSON.stringify(inboundTextWebhookFixture),
      signatureHeader: "sha256=deadbeef",
      env: configuredEnv,
      store,
      sendText,
    });
    expect(result.status).toBe(401);
    expect(store.messages).toHaveLength(0);
    expect(sendText).not.toHaveBeenCalled();
  });

  it("stores the inbound message and replies with the next flow step", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    store.activeFlow = {
      flowId: "flow-1",
      steps: [
        { position: 0, body_text: "Hola, el adelanto Yape es S/ 20." },
        { position: 1, body_text: "Cuando pagues, envía el pantallazo." },
      ],
    };
    const sendText = vi.fn(async () => ({
      ok: true as const,
      providerMessageId: "wamid.FIXTURE_OUTBOUND_1",
    }));

    const signed = signedPost(inboundTextWebhookFixture);
    const first = await handleWhatsAppWebhookPost({
      ...signed,
      env: configuredEnv,
      store,
      sendText,
    });

    expect(first.status).toBe(200);
    expect(store.messages.filter((m) => m.direction === "inbound")).toHaveLength(
      1,
    );
    expect(sendText).toHaveBeenCalledWith({
      to: "51987654321",
      body: "Hola, el adelanto Yape es S/ 20.",
    });
    expect(store.conversations.get("51987654321")?.nextFlowStepIndex).toBe(1);

    const secondPayload = structuredClone(inboundTextWebhookFixture);
    secondPayload.entry[0]!.changes[0]!.value.messages[0]!.id =
      "wamid.FIXTURE_INBOUND_2";
    secondPayload.entry[0]!.changes[0]!.value.messages[0]!.text.body =
      "Ok, te pago";
    const second = await handleWhatsAppWebhookPost({
      ...signedPost(secondPayload),
      env: configuredEnv,
      store,
      sendText,
    });
    expect(second.status).toBe(200);
    expect(sendText).toHaveBeenLastCalledWith({
      to: "51987654321",
      body: "Cuando pagues, envía el pantallazo.",
    });
  });

  it("is idempotent for the same provider message id", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    const sendText = vi.fn(async () => ({
      ok: true as const,
      providerMessageId: "wamid.OUT",
    }));
    const signed = signedPost(inboundTextWebhookFixture);

    await handleWhatsAppWebhookPost({
      ...signed,
      env: configuredEnv,
      store,
      sendText,
    });
    await handleWhatsAppWebhookPost({
      ...signed,
      env: configuredEnv,
      store,
      sendText,
    });

    expect(store.messages.filter((m) => m.direction === "inbound")).toHaveLength(
      1,
    );
    expect(sendText).toHaveBeenCalledTimes(1);
  });

  it("replies with the advisor fallback when there is no active flow", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    const sendText = vi.fn(async () => ({
      ok: true as const,
      providerMessageId: "wamid.OUT",
    }));

    await handleWhatsAppWebhookPost({
      ...signedPost(inboundTextWebhookFixture),
      env: configuredEnv,
      store,
      sendText,
    });

    expect(sendText).toHaveBeenCalledWith({
      to: "51987654321",
      body: WHATSAPP_ADVISOR_FALLBACK_MESSAGE,
    });
  });

  it("skips signature checks when WHATSAPP_APP_SECRET is not configured", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    const sendText = vi.fn(async () => ({
      ok: true as const,
      providerMessageId: "wamid.OUT",
    }));

    const result = await handleWhatsAppWebhookPost({
      rawBody: JSON.stringify(inboundTextWebhookFixture),
      signatureHeader: null,
      env: { ...configuredEnv, appSecret: null },
      store,
      sendText,
    });
    expect(result.status).toBe(200);
    expect(store.messages.some((m) => m.direction === "inbound")).toBe(true);
  });

  it("updates outbound status from a delivery webhook", async () => {
    const store = new MemoryWhatsAppStore();
    store.messages.push({
      providerMessageId: "wamid.FIXTURE_OUTBOUND_1",
      direction: "outbound",
      bodyText: "hola",
      status: "sent",
      conversationId: "conv-1",
    });

    const result = await handleWhatsAppWebhookPost({
      ...signedPost(inboundStatusWebhookFixture),
      env: configuredEnv,
      store,
      sendText: vi.fn(),
    });
    expect(result.status).toBe(200);
    expect(store.messages[0]?.status).toBe("delivered");
  });

  it("logs a saved inbound without changing the 200 EVENT_RECEIVED ack", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    const sendText = vi.fn(async () => ({
      ok: true as const,
      providerMessageId: "wamid.OUT",
    }));

    const result = await handleWhatsAppWebhookPost({
      ...signedPost(inboundTextWebhookFixture),
      env: configuredEnv,
      store,
      sendText,
    });

    expect(result).toEqual({ status: 200, body: "EVENT_RECEIVED" });
    const lines = webhookLogLines(info);
    expect(lines.some((line) => line.startsWith(WHATSAPP_WEBHOOK_LOG_PREFIX))).toBe(
      true,
    );
    expect(lines).toContain(
      `[whatsapp-webhook] saved phone_number_id=${FIXTURE_PHONE_NUMBER_ID} tenant_resolved=true`,
    );
    expect(lines.join("\n")).not.toContain("Hola, quiero lentes");
    expect(lines.join("\n")).not.toContain(FIXTURE_APP_SECRET);
    expect(lines.join("\n")).not.toContain("fixture-access-token");
  });

  it("logs a duplicate skip and still returns 200 EVENT_RECEIVED", async () => {
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    const sendText = vi.fn(async () => ({
      ok: true as const,
      providerMessageId: "wamid.OUT",
    }));
    const signed = signedPost(inboundTextWebhookFixture);

    await handleWhatsAppWebhookPost({
      ...signed,
      env: configuredEnv,
      store,
      sendText,
    });

    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const second = await handleWhatsAppWebhookPost({
      ...signed,
      env: configuredEnv,
      store,
      sendText,
    });

    expect(second).toEqual({ status: 200, body: "EVENT_RECEIVED" });
    expect(webhookLogLines(info)).toContain(
      `[whatsapp-webhook] skip reason=duplicate phone_number_id=${FIXTURE_PHONE_NUMBER_ID} tenant_resolved=unknown`,
    );
  });

  it("logs tenant_null skip and still returns 200 EVENT_RECEIVED", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const store = new MemoryWhatsAppStore();
    store.boundPhoneNumberId = FIXTURE_PHONE_NUMBER_ID;
    store.tenant = null;
    const sendText = vi.fn();

    const result = await handleWhatsAppWebhookPost({
      ...signedPost(inboundTextWebhookFixture),
      env: configuredEnv,
      store,
      sendText,
    });

    expect(result).toEqual({ status: 200, body: "EVENT_RECEIVED" });
    expect(store.messages).toHaveLength(0);
    expect(sendText).not.toHaveBeenCalled();
    expect(webhookLogLines(info)).toContain(
      `[whatsapp-webhook] skip reason=tenant_null phone_number_id=${FIXTURE_PHONE_NUMBER_ID} tenant_resolved=false`,
    );
  });

  it("logs parser_no_messages for a status-only webhook", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const store = new MemoryWhatsAppStore();

    const result = await handleWhatsAppWebhookPost({
      ...signedPost(inboundStatusWebhookFixture),
      env: configuredEnv,
      store,
      sendText: vi.fn(),
    });

    expect(result).toEqual({ status: 200, body: "EVENT_RECEIVED" });
    expect(webhookLogLines(info)).toContain(
      `[whatsapp-webhook] skip reason=parser_no_messages messages=0 statuses=1 phone_number_id=${FIXTURE_PHONE_NUMBER_ID} tenant_resolved=false`,
    );
  });
});
