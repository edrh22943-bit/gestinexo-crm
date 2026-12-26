import { describe, expect, it } from "vitest";
import { WHATSAPP_ADVISOR_FALLBACK_MESSAGE } from "./constants";
import { decideFlowReply } from "./flow-reply";

describe("decideFlowReply", () => {
  const steps = [
    { position: 0, body_text: "Paso 1" },
    { position: 1, body_text: null },
    { position: 2, body_text: "Paso 3" },
  ];

  it("sends the first text step of a newly activated flow", () => {
    expect(
      decideFlowReply({
        activeFlowId: "flow-1",
        conversationFlowId: null,
        nextStepIndex: 0,
        steps,
      }),
    ).toMatchObject({ body: "Paso 1", usedFlow: true, nextIndex: 1 });
  });

  it("skips media-only steps", () => {
    expect(
      decideFlowReply({
        activeFlowId: "flow-1",
        conversationFlowId: "flow-1",
        nextStepIndex: 1,
        steps,
      }),
    ).toMatchObject({ body: "Paso 3", usedFlow: true, nextIndex: 3 });
  });

  it("falls back when there is no active flow", () => {
    expect(
      decideFlowReply({
        activeFlowId: null,
        conversationFlowId: null,
        nextStepIndex: 0,
        steps,
      }).body,
    ).toBe(WHATSAPP_ADVISOR_FALLBACK_MESSAGE);
  });
});
