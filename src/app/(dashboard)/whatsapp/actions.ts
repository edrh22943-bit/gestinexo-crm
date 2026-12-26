"use server";

import { revalidatePath } from "next/cache";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import { sendWhatsAppText } from "@/lib/whatsapp/cloud-api";
import { canSendWhatsAppText, getWhatsAppEnv } from "@/lib/whatsapp/env";
import {
  WHATSAPP_SCHEMA_MISSING_MESSAGE,
} from "@/lib/whatsapp/constants";
import { isMissingWhatsAppSchemaError } from "@/lib/whatsapp/schema";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";

export type WhatsAppActionState = {
  error?: string;
  success?: string;
};

function schemaOrCrmError(error: unknown): string {
  if (isMissingWhatsAppSchemaError(error)) {
    return WHATSAPP_SCHEMA_MISSING_MESSAGE;
  }
  return toUserFacingCrmError(error, "conversation");
}

export async function bindWhatsAppConnectionAction(
  prev: WhatsAppActionState,
  formData: FormData,
): Promise<WhatsAppActionState> {
  void prev;
  void formData;
  const membership = await requireActiveMembership();
  const env = getWhatsAppEnv();
  if (!env.phoneNumberId) {
    return {
      error:
        "Falta WHATSAPP_PHONE_NUMBER_ID en .env.local. Configúralo y reinicia el servidor.",
    };
  }

  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const { data: taken, error: takenError } = await supabase
    .from("whatsapp_connections")
    .select("id, business_id")
    .eq("phone_number_id", env.phoneNumberId)
    .maybeSingle();

  if (takenError) return { error: schemaOrCrmError(takenError) };
  if (taken && taken.business_id !== filter.business_id) {
    return {
      error: "Este número de WhatsApp ya está vinculado a otro negocio.",
    };
  }

  const { data: existing } = await supabase
    .from("whatsapp_connections")
    .select("id")
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("whatsapp_connections")
      .update({
        phone_number_id: env.phoneNumberId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id);
    if (error) return { error: schemaOrCrmError(error) };
  } else {
    const { error } = await supabase.from("whatsapp_connections").insert({
      organization_id: filter.organization_id,
      business_id: filter.business_id,
      phone_number_id: env.phoneNumberId,
    });
    if (error) return { error: schemaOrCrmError(error) };
  }

  revalidatePath("/whatsapp");
  return { success: "Número vinculado a este negocio." };
}

export async function sendWhatsAppReplyAction(
  _prev: WhatsAppActionState,
  formData: FormData,
): Promise<WhatsAppActionState> {
  const membership = await requireActiveMembership();
  const conversationId = String(formData.get("conversationId") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  if (!conversationId) return { error: "Conversación no válida" };
  if (!body) return { error: "Escribe un mensaje para enviar" };
  if (body.length > 4096) return { error: "El mensaje supera 4096 caracteres" };

  const env = getWhatsAppEnv();
  if (!canSendWhatsAppText(env) || !env.accessToken || !env.phoneNumberId) {
    return {
      error:
        "Faltan WHATSAPP_ACCESS_TOKEN o WHATSAPP_PHONE_NUMBER_ID en .env.local. El CRM no puede enviar todavía.",
    };
  }

  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const { data: conversation, error: convError } = await supabase
    .from("whatsapp_conversations")
    .select("*")
    .eq("id", conversationId)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .maybeSingle();

  if (convError) return { error: schemaOrCrmError(convError) };
  if (!conversation) return { error: "Conversación no encontrada o sin permiso" };

  const sent = await sendWhatsAppText({
    to: conversation.customer_wa_id,
    body,
    accessToken: env.accessToken,
    phoneNumberId: env.phoneNumberId,
  });

  const { error: insertError } = await supabase.from("whatsapp_messages").insert({
    organization_id: filter.organization_id,
    business_id: filter.business_id,
    conversation_id: conversation.id,
    contact_id: conversation.contact_id,
    direction: "outbound",
    provider_message_id: sent.ok ? sent.providerMessageId : null,
    message_type: "text",
    body_text: body,
    status: sent.ok ? "sent" : "failed",
    error_message: sent.ok ? null : sent.error,
  });

  if (insertError) return { error: schemaOrCrmError(insertError) };

  await supabase
    .from("whatsapp_conversations")
    .update({
      last_message_preview: body.slice(0, 180),
      last_message_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", conversation.id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id);

  revalidatePath("/whatsapp");
  revalidatePath(`/whatsapp/${conversation.id}`);

  if (!sent.ok) {
    return { error: `No se pudo enviar: ${sent.error}` };
  }
  return { success: "Mensaje enviado" };
}
