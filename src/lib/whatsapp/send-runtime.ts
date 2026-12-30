import {
  downloadWhatsAppMedia,
  sendWhatsAppMedia,
  sendWhatsAppText,
} from "./cloud-api";
import { canSendWhatsAppText, getWhatsAppEnv, type WhatsAppEnv } from "./env";
import type { DownloadMediaFn, SendMediaFn, SendTextFn } from "./webhook";

export function createWhatsAppSenders(env: WhatsAppEnv = getWhatsAppEnv()): {
  sendText: SendTextFn;
  sendMedia: SendMediaFn;
  downloadMedia: DownloadMediaFn;
} {
  return {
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
    sendMedia: async (media) => {
      if (!canSendWhatsAppText(env) || !env.accessToken || !env.phoneNumberId) {
        return { ok: false, error: "Cloud API no configurada" };
      }
      return sendWhatsAppMedia({
        ...media,
        accessToken: env.accessToken,
        phoneNumberId: env.phoneNumberId,
      });
    },
    downloadMedia: async ({ mediaId }) => {
      if (!env.accessToken) {
        return { ok: false, error: "Cloud API no configurada" };
      }
      return downloadWhatsAppMedia({
        mediaId,
        accessToken: env.accessToken,
      });
    },
  };
}
