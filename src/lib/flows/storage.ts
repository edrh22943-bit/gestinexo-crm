import "server-only";

import {
  MESSAGE_FLOW_MEDIA_BUCKET,
  mediaPathBelongsToTenant,
} from "@/lib/flows/media";
import type { createClient } from "@/lib/supabase/server";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export async function uploadFlowMedia(
  supabase: ServerClient,
  input: {
    path: string;
    bytes: ArrayBuffer | Uint8Array | Buffer;
    contentType: string;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const body =
    input.bytes instanceof ArrayBuffer
      ? new Uint8Array(input.bytes)
      : input.bytes;
  const { error } = await supabase.storage
    .from(MESSAGE_FLOW_MEDIA_BUCKET)
    .upload(input.path, body, {
      contentType: input.contentType,
      upsert: false,
    });
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function removeFlowMedia(
  supabase: ServerClient,
  paths: string[],
  organizationId: string,
  businessId: string,
): Promise<void> {
  const allowed = paths.filter((path) =>
    mediaPathBelongsToTenant(path, organizationId, businessId),
  );
  if (allowed.length === 0) return;
  await supabase.storage.from(MESSAGE_FLOW_MEDIA_BUCKET).remove(allowed);
}

export async function signFlowMediaUrl(
  supabase: ServerClient,
  path: string | null | undefined,
  organizationId: string,
  businessId: string,
  expiresInSeconds = 60 * 60,
): Promise<string | null> {
  if (!path) return null;
  if (!mediaPathBelongsToTenant(path, organizationId, businessId)) {
    return null;
  }
  const { data, error } = await supabase.storage
    .from(MESSAGE_FLOW_MEDIA_BUCKET)
    .createSignedUrl(path, expiresInSeconds);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
