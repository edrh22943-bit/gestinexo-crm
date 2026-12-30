import "server-only";

import { isMissingFlowsSchemaError } from "@/lib/flows/schema";
import {
  legacyMediaId,
  type StepMediaRecord,
} from "@/lib/flows/step-media";
import type { createClient } from "@/lib/supabase/server";
import type {
  MessageFlowMediaKind,
  MessageFlowStepMediaRow,
  MessageFlowStepRow,
} from "@/types/database";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

export type LoadStepMediaResult =
  | { ok: true; tableReady: boolean; byStepId: Map<string, StepMediaRecord[]> }
  | { ok: false; error: string };

function asKind(value: string | null | undefined): MessageFlowMediaKind | null {
  return value === "image" || value === "video" ? value : null;
}

function recordFromRow(row: MessageFlowStepMediaRow): StepMediaRecord | null {
  const kind = asKind(row.media_kind);
  if (!kind || !row.media_path) return null;
  return {
    id: row.id,
    stepId: row.step_id,
    position: row.position,
    kind,
    path: row.media_path,
    mime: row.media_mime,
  };
}

export function legacyMediaFromStep(
  step: Pick<
    MessageFlowStepRow,
    "id" | "media_kind" | "media_path" | "media_mime"
  >,
): StepMediaRecord | null {
  const kind = asKind(step.media_kind);
  if (!kind || !step.media_path) return null;
  return {
    id: legacyMediaId(step.id),
    stepId: step.id,
    position: 0,
    kind,
    path: step.media_path,
    mime: step.media_mime,
  };
}

export function mediaForStep(
  step: Pick<
    MessageFlowStepRow,
    "id" | "media_kind" | "media_path" | "media_mime"
  >,
  byStepId: Map<string, StepMediaRecord[]>,
): StepMediaRecord[] {
  const rows = byStepId.get(step.id) ?? [];
  if (rows.length > 0) {
    return [...rows].sort((a, b) => a.position - b.position);
  }
  const legacy = legacyMediaFromStep(step);
  return legacy ? [legacy] : [];
}

export async function loadFlowStepMedia(
  supabase: ServerClient,
  input: {
    flowId: string;
    organizationId: string;
    businessId: string;
  },
): Promise<LoadStepMediaResult> {
  const { data, error } = await supabase
    .from("message_flow_step_media")
    .select("*")
    .eq("flow_id", input.flowId)
    .eq("organization_id", input.organizationId)
    .eq("business_id", input.businessId)
    .order("position", { ascending: true });

  if (error) {
    if (isMissingFlowsSchemaError(error)) {
      return { ok: true, tableReady: false, byStepId: new Map() };
    }
    return { ok: false, error: error.message };
  }

  const byStepId = new Map<string, StepMediaRecord[]>();
  for (const row of (data ?? []) as MessageFlowStepMediaRow[]) {
    const record = recordFromRow(row);
    if (!record) continue;
    const list = byStepId.get(record.stepId) ?? [];
    list.push(record);
    byStepId.set(record.stepId, list);
  }
  return { ok: true, tableReady: true, byStepId };
}

export async function loadStepMedia(
  supabase: ServerClient,
  input: {
    stepId: string;
    flowId: string;
    organizationId: string;
    businessId: string;
  },
): Promise<
  | { ok: true; tableReady: boolean; items: StepMediaRecord[] }
  | { ok: false; error: string }
> {
  const loaded = await loadFlowStepMedia(supabase, input);
  if (!loaded.ok) return loaded;
  return {
    ok: true,
    tableReady: loaded.tableReady,
    items: loaded.byStepId.get(input.stepId) ?? [],
  };
}
