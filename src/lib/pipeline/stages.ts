/**
 * Etapas cerradas: plantilla Yape usa «Entregado»; se conservan
 * «Ganado» / «Perdido» por compatibilidad con seeds anteriores.
 * Dashboard “abiertas” / monto de pipeline excluyen esas etapas por nombre.
 */

const CLOSED_STAGE_NAMES = new Set(["entregado", "ganado", "perdido"]);

export function isClosedStageName(name: string): boolean {
  return CLOSED_STAGE_NAMES.has(name.trim().toLowerCase());
}

export function isOpenStageName(name: string): boolean {
  return !isClosedStageName(name);
}

export type StageRef = { id: string; name: string };

/**
 * Returns the set of stage ids considered closed for a business pipeline.
 */
export function closedStageIds(stages: StageRef[]): Set<string> {
  return new Set(
    stages.filter((s) => isClosedStageName(s.name)).map((s) => s.id),
  );
}

export type LeadAmountRow = {
  stage_id: string;
  amount: number | string | null;
};

export type PipelineMetrics = {
  openLeadCount: number;
  pipelineAmount: number;
  totalLeadCount: number;
};

/**
 * Computes open-opportunity count and pipeline amount for the current business.
 * Closed = stage name Ganado/Perdido (case-insensitive). Unknown stage → open.
 */
export function computePipelineMetrics(
  leads: LeadAmountRow[],
  stages: StageRef[],
  coerceAmount: (value: number | string | null | undefined) => number | null,
): PipelineMetrics {
  const closed = closedStageIds(stages);
  let openLeadCount = 0;
  let pipelineAmount = 0;

  for (const lead of leads) {
    const isClosed = closed.has(lead.stage_id);
    if (!isClosed) {
      openLeadCount += 1;
      const amount = coerceAmount(lead.amount);
      if (amount != null) {
        pipelineAmount += amount;
      }
    }
  }

  return {
    openLeadCount,
    pipelineAmount: Math.round(pipelineAmount * 100) / 100,
    totalLeadCount: leads.length,
  };
}
