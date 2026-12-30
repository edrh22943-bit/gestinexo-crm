import { notFound } from "next/navigation";
import { WhatsAppThread } from "@/components/whatsapp/whatsapp-thread";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";
import { WHATSAPP_SCHEMA_MISSING_MESSAGE } from "@/lib/whatsapp/constants";
import { canSendWhatsAppText } from "@/lib/whatsapp/env";
import { isMissingWhatsAppSchemaError } from "@/lib/whatsapp/schema";
import { signInboundMediaUrl } from "@/lib/whatsapp/inbound-media-storage";
import type {
  WhatsAppConversationRow,
  WhatsAppMessageRow,
} from "@/types/database";

export const instant = false;

export default async function WhatsAppThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const membership = await requireActiveMembership();
  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const { data: conversation, error } = await supabase
    .from("whatsapp_conversations")
    .select("*")
    .eq("id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .maybeSingle();

  if (error) {
    return (
      <p
        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        role="alert"
      >
        {isMissingWhatsAppSchemaError(error)
          ? WHATSAPP_SCHEMA_MISSING_MESSAGE
          : toUserFacingCrmError(error, "conversation")}
      </p>
    );
  }

  if (!conversation) {
    notFound();
  }

  const { data: messages, error: messagesError } = await supabase
    .from("whatsapp_messages")
    .select("*")
    .eq("conversation_id", id)
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .order("created_at", { ascending: true });

  if (messagesError) {
    return (
      <p
        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        role="alert"
      >
        {toUserFacingCrmError(messagesError, "conversation")}
      </p>
    );
  }

  const rows = (messages ?? []) as WhatsAppMessageRow[];
  const mediaUrls: Record<string, string> = {};
  for (const message of rows) {
    const signed = await signInboundMediaUrl(
      supabase,
      message.media_path,
      filter.organization_id,
      filter.business_id,
    );
    if (signed) mediaUrls[message.id] = signed;
  }

  let saleHref: string | null = null;
  if (conversation.contact_id) {
    const { data: lead } = await supabase
      .from("leads")
      .select("id")
      .eq("contact_id", conversation.contact_id)
      .eq("organization_id", filter.organization_id)
      .eq("business_id", filter.business_id)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    saleHref = lead?.id ? `/leads/${lead.id}` : null;
  }

  return (
    <WhatsAppThread
      conversation={conversation as WhatsAppConversationRow}
      messages={rows}
      canSend={canSendWhatsAppText()}
      mediaUrls={mediaUrls}
      contactHref={
        conversation.contact_id ? `/contacts/${conversation.contact_id}` : null
      }
      saleHref={saleHref}
    />
  );
}
