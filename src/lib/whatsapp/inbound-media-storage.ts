import "server-only";

import {
  inboundMediaPathBelongsToTenant,
  WHATSAPP_INBOUND_MEDIA_BUCKET,
} from "@/lib/whatsapp/inbound-media";
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export async function signInboundMediaUrl(
  supabase: ServerClient,
  path: string | null | undefined,
  organizationId: string,
  businessId: string,
  expiresInSeconds = 60 * 60,
): Promise<string | null> {
  if (!path) return null;
  if (!inboundMediaPathBelongsToTenant(path, organizationId, businessId)) {
    return null;
  }
  const { data, error } = await supabase.storage
    .from(WHATSAPP_INBOUND_MEDIA_BUCKET)
    .createSignedUrl(path, expiresInSeconds);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
