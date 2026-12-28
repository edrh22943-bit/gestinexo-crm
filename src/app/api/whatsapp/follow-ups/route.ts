import { processWhatsAppFollowUps } from "@/lib/whatsapp/follow-up-run";
import { getWhatsAppEnv } from "@/lib/whatsapp/env";
import { createWhatsAppSenders } from "@/lib/whatsapp/send-runtime";
import { createSupabaseWhatsAppStore } from "@/lib/whatsapp/supabase-store";

export const instant = false;

function authorized(request: Request, verifyToken: string | null): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  const header = request.headers.get("authorization");
  if (verifyToken && header === `Bearer ${verifyToken}`) return true;
  const cron = process.env.CRON_SECRET?.trim();
  if (cron && header === `Bearer ${cron}`) return true;
  if (process.env.VERCEL && request.headers.get("x-vercel-cron") === "1") {
    return true;
  }
  return false;
}

async function run(request: Request) {
  const env = getWhatsAppEnv();
  if (!authorized(request, env.verifyToken)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const url = new URL(request.url);
  const force = url.searchParams.get("forzar") === "1";
  const waitMs =
    force && process.env.NODE_ENV !== "production" ? 0 : undefined;

  try {
    const senders = createWhatsAppSenders(env);
    const result = await processWhatsAppFollowUps({
      store: createSupabaseWhatsAppStore(),
      env,
      sendText: senders.sendText,
      sendMedia: senders.sendMedia,
      waitMs,
    });
    return Response.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Follow-up error";
    if (/Missing required environment variable/i.test(message)) {
      return new Response("Supabase server credentials missing", { status: 503 });
    }
    return new Response("Follow-up processing failed", { status: 500 });
  }
}

export async function GET(request: Request) {
  return run(request);
}

export async function POST(request: Request) {
  return run(request);
}
