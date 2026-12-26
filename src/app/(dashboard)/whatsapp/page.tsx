import { WhatsAppInbox } from "@/components/whatsapp/whatsapp-inbox";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";
import { WHATSAPP_SCHEMA_MISSING_MESSAGE } from "@/lib/whatsapp/constants";
import { getWhatsAppEnv, getWhatsAppEnvFlags } from "@/lib/whatsapp/env";
import { isMissingWhatsAppSchemaError } from "@/lib/whatsapp/schema";
import type { WhatsAppConversationRow } from "@/types/database";

export const instant = false;

export default async function WhatsAppPage() {
  const membership = await requireActiveMembership();
  const filter = toTenantFilter(membership);
  const supabase = await createClient();
  const flags = getWhatsAppEnvFlags();
  const env = getWhatsAppEnv();

  const { data: connection, error: connectionError } = await supabase
    .from("whatsapp_connections")
    .select("*")
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .maybeSingle();

  const { data: conversations, error: conversationsError } = await supabase
    .from("whatsapp_conversations")
    .select("*")
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id)
    .order("last_message_at", { ascending: false, nullsFirst: false });

  const schemaMissing = Boolean(
    (connectionError && isMissingWhatsAppSchemaError(connectionError)) ||
      (conversationsError && isMissingWhatsAppSchemaError(conversationsError)),
  );
  const loadError = connectionError || conversationsError;

  return (
    <WhatsAppInbox
      conversations={(conversations ?? []) as WhatsAppConversationRow[]}
      connection={connection}
      flags={flags}
      phoneNumberIdConfigured={Boolean(env.phoneNumberId)}
      schemaMissing={schemaMissing}
      schemaMessage={WHATSAPP_SCHEMA_MISSING_MESSAGE}
      loadError={
        loadError && !schemaMissing
          ? toUserFacingCrmError(loadError, "conversation")
          : null
      }
    />
  );
}
