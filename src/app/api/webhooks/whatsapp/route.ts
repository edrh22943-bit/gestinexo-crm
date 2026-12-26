import { sendWhatsAppText } from "@/lib/whatsapp/cloud-api";
import { canSendWhatsAppText, getWhatsAppEnv } from "@/lib/whatsapp/env";
import { createSupabaseWhatsAppStore } from "@/lib/whatsapp/supabase-store";
import {
  handleWhatsAppWebhookGet,
  handleWhatsAppWebhookPost,
} from "@/lib/whatsapp/webhook";

export const instant = false;

export async function GET(request: Request) {
  const env = getWhatsAppEnv();
  const result = handleWhatsAppWebhookGet({
    url: request.url,
    verifyToken: env.verifyToken,
  });
  return new Response(result.body, {
    status: result.status,
    headers: { "Content-Type": result.contentType },
  });
}

export async function POST(request: Request) {
  const env = getWhatsAppEnv();
  const rawBody = await request.text();
  const signatureHeader = request.headers.get("x-hub-signature-256");

  try {
    const result = await handleWhatsAppWebhookPost({
      rawBody,
      signatureHeader,
      env,
      store: createSupabaseWhatsAppStore(),
      sendText: async ({ to, body }) => {
        if (!canSendWhatsAppText(env) || !env.accessToken || !env.phoneNumberId) {
          return { ok: false, error: "Cloud API no configurada" };
        }
        return sendWhatsAppText({
          to,
          body,
          accessToken: env.accessToken,
          phoneNumberId: env.phoneNumberId,
        });
      },
    });
    return new Response(result.body, {
      status: result.status,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook error";
    if (/Missing required environment variable/i.test(message)) {
      return new Response("Supabase server credentials missing", { status: 503 });
    }
    return new Response("Webhook processing failed", { status: 500 });
  }
}
