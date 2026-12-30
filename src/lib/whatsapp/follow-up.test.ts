import { describe, expect, it } from "vitest";
import { decideFollowUp, FOLLOWUP_REMINDER_TYPE } from "./follow-up";

const waitMs = 10 * 60 * 1000;

function msg(
  partial: Partial<{
    direction: "inbound" | "outbound";
    messageType: string;
    status: string;
    createdAt: string;
  }> & { createdAt: string },
) {
  return {
    direction: "outbound" as const,
    messageType: "text",
    status: "sent",
    ...partial,
  };
}

describe("decideFollowUp", () => {
  it("no recuerda si aún no pasan 10 minutos", () => {
    const now = new Date("2026-12-28T18:09:00.000Z");
    expect(
      decideFollowUp({
        now,
        waitMs,
        messages: [
          msg({
            direction: "inbound",
            status: "received",
            createdAt: "2026-12-28T18:00:00.000Z",
          }),
          msg({ createdAt: "2026-12-28T18:00:05.000Z" }),
        ],
      }),
    ).toBeNull();
  });

  it("pide recordatorio a los 10 minutos sin respuesta del cliente", () => {
    const now = new Date("2026-12-28T18:10:05.000Z");
    expect(
      decideFollowUp({
        now,
        waitMs,
        messages: [
          msg({
            direction: "inbound",
            status: "received",
            createdAt: "2026-12-28T18:00:00.000Z",
          }),
          msg({ createdAt: "2026-12-28T18:00:05.000Z" }),
        ],
      }),
    ).toBe("reminder");
  });

  it("reenvía la oferta 10 minutos después del recordatorio", () => {
    const now = new Date("2026-12-28T18:20:05.000Z");
    expect(
      decideFollowUp({
        now,
        waitMs,
        messages: [
          msg({
            direction: "inbound",
            status: "received",
            createdAt: "2026-12-28T18:00:00.000Z",
          }),
          msg({ createdAt: "2026-12-28T18:00:05.000Z" }),
          msg({
            messageType: FOLLOWUP_REMINDER_TYPE,
            createdAt: "2026-12-28T18:10:05.000Z",
          }),
        ],
      }),
    ).toBe("offer");
  });

  it("no dispara al arrancar un seguimiento que venció con el CRM apagado", () => {
    const now = new Date("2026-12-30T16:11:45.000Z");
    expect(
      decideFollowUp({
        now,
        waitMs,
        startedAt: new Date("2026-12-30T16:10:00.000Z"),
        messages: [
          msg({
            direction: "inbound",
            status: "received",
            createdAt: "2026-12-30T08:09:29.000Z",
          }),
          msg({ createdAt: "2026-12-30T08:09:34.000Z" }),
          msg({
            messageType: FOLLOWUP_REMINDER_TYPE,
            createdAt: "2026-12-30T08:19:53.000Z",
          }),
        ],
      }),
    ).toBeNull();
  });

  it("se detiene si el cliente volvió a escribir y aún no pasan 10 minutos", () => {
    const now = new Date("2026-12-28T18:15:00.000Z");
    expect(
      decideFollowUp({
        now,
        waitMs,
        messages: [
          msg({
            direction: "inbound",
            status: "received",
            createdAt: "2026-12-28T18:00:00.000Z",
          }),
          msg({ createdAt: "2026-12-28T18:00:05.000Z" }),
          msg({
            direction: "inbound",
            status: "received",
            createdAt: "2026-12-28T18:12:00.000Z",
          }),
          msg({ createdAt: "2026-12-28T18:12:04.000Z" }),
        ],
      }),
    ).toBeNull();
  });
});
