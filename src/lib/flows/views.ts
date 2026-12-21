import { signFlowMediaUrl } from "@/lib/flows/storage";
import type { createClient } from "@/lib/supabase/server";
import type { MessageFlowMediaKind, MessageFlowStepRow } from "@/types/database";

export type FlowStepView = {
  id: string;
  position: number;
  bodyText: string | null;
  mediaKind: MessageFlowMediaKind | null;
  mediaUrl: string | null;
  mediaMime: string | null;
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export async function toFlowStepViews(
  supabase: ServerClient,
  steps: MessageFlowStepRow[],
  organizationId: string,
  businessId: string,
): Promise<FlowStepView[]> {
  const ordered = [...steps].sort((a, b) => {
    if (a.position !== b.position) return a.position - b.position;
    return a.created_at.localeCompare(b.created_at);
  });

  return Promise.all(
    ordered.map(async (step) => ({
      id: step.id,
      position: step.position,
      bodyText: step.body_text,
      mediaKind: step.media_kind,
      mediaUrl: await signFlowMediaUrl(
        supabase,
        step.media_path,
        organizationId,
        businessId,
      ),
      mediaMime: step.media_mime,
    })),
  );
}
