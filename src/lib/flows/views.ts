import {
  loadFlowStepMedia,
  mediaForStep,
} from "@/lib/flows/load-step-media";
import { signFlowMediaUrl } from "@/lib/flows/storage";
import type { createClient } from "@/lib/supabase/server";
import type { MessageFlowMediaKind, MessageFlowStepRow } from "@/types/database";

export type FlowStepMediaView = {
  id: string;
  kind: MessageFlowMediaKind;
  url: string | null;
  mime: string | null;
};

export type FlowStepView = {
  id: string;
  position: number;
  bodyText: string | null;
  mediaKind: MessageFlowMediaKind | null;
  mediaUrl: string | null;
  mediaMime: string | null;
  media: FlowStepMediaView[];
};

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export async function toFlowStepViews(
  supabase: ServerClient,
  steps: MessageFlowStepRow[],
  organizationId: string,
  businessId: string,
  flowId?: string,
): Promise<FlowStepView[]> {
  const ordered = [...steps].sort((a, b) => {
    if (a.position !== b.position) return a.position - b.position;
    return a.created_at.localeCompare(b.created_at);
  });

  const resolvedFlowId = flowId ?? ordered[0]?.flow_id;
  const loaded = resolvedFlowId
    ? await loadFlowStepMedia(supabase, {
        flowId: resolvedFlowId,
        organizationId,
        businessId,
      })
    : { ok: true as const, tableReady: false, byStepId: new Map() };

  const byStepId = loaded.ok ? loaded.byStepId : new Map();

  return Promise.all(
    ordered.map(async (step) => {
      const items = mediaForStep(step, byStepId);
      const media = await Promise.all(
        items.map(async (item) => ({
          id: item.id,
          kind: item.kind,
          url: await signFlowMediaUrl(
            supabase,
            item.path,
            organizationId,
            businessId,
          ),
          mime: item.mime,
        })),
      );
      const first = media[0] ?? null;
      return {
        id: step.id,
        position: step.position,
        bodyText: step.body_text,
        mediaKind: first?.kind ?? step.media_kind,
        mediaUrl: first?.url ?? null,
        mediaMime: first?.mime ?? step.media_mime,
        media,
      };
    }),
  );
}
