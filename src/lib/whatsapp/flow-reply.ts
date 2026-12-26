import { WHATSAPP_ADVISOR_FALLBACK_MESSAGE } from "./constants";

export type FlowStepForReply = {
  position: number;
  body_text: string | null;
};

export type FlowReplyDecision = {
  body: string;
  usedFlow: boolean;
  nextIndex: number;
  flowId: string | null;
};

/**
 * Picks the next text step of the active sales flow.
 * Media-only steps are skipped (this PR sends text only).
 * If there is no active flow or no remaining text, returns the advisor fallback.
 */
export function decideFlowReply(input: {
  activeFlowId: string | null;
  conversationFlowId: string | null;
  nextStepIndex: number;
  steps: FlowStepForReply[];
}): FlowReplyDecision {
  if (!input.activeFlowId) {
    return {
      body: WHATSAPP_ADVISOR_FALLBACK_MESSAGE,
      usedFlow: false,
      nextIndex: 0,
      flowId: null,
    };
  }

  const ordered = [...input.steps].sort((a, b) => a.position - b.position);
  const startIndex =
    input.conversationFlowId === input.activeFlowId
      ? Math.max(0, input.nextStepIndex)
      : 0;

  for (let i = startIndex; i < ordered.length; i += 1) {
    const text = ordered[i]?.body_text?.trim();
    if (text) {
      return {
        body: text,
        usedFlow: true,
        nextIndex: i + 1,
        flowId: input.activeFlowId,
      };
    }
  }

  return {
    body: WHATSAPP_ADVISOR_FALLBACK_MESSAGE,
    usedFlow: false,
    nextIndex: ordered.length,
    flowId: input.activeFlowId,
  };
}
