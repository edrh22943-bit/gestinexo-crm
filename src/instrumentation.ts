export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.VITEST) return;
  if (process.env.WHATSAPP_FOLLOWUP_DISABLED === "1") return;

  const globalState = globalThis as typeof globalThis & {
    __gestinexoWhatsAppFollowUp?: boolean;
  };
  if (globalState.__gestinexoWhatsAppFollowUp) return;
  globalState.__gestinexoWhatsAppFollowUp = true;

  const { processWhatsAppFollowUps } = await import(
    "./lib/whatsapp/follow-up-run"
  );
  const { getWhatsAppEnv } = await import("./lib/whatsapp/env");
  const { createWhatsAppSenders } = await import("./lib/whatsapp/send-runtime");
  const { createSupabaseWhatsAppStore } = await import(
    "./lib/whatsapp/supabase-store"
  );

  const tick = async () => {
    try {
      const env = getWhatsAppEnv();
      const senders = createWhatsAppSenders(env);
      await processWhatsAppFollowUps({
        store: createSupabaseWhatsAppStore(),
        env,
        sendText: senders.sendText,
        sendMedia: senders.sendMedia,
      });
    } catch {
      // El CRM puede arrancar sin Supabase; el recordatorio reintenta luego.
    }
  };

  setInterval(() => {
    void tick();
  }, 30_000);
}
