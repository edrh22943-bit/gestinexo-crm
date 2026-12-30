import { describe, expect, it } from "vitest";
import {
  buildFlowInsert,
  buildFlowUpdate,
  buildStepInsert,
  buildStepUpdate,
  moveStepOrder,
} from "./payload";

const scopeA = { organizationId: "org_a", businessId: "biz_a" };

describe("buildFlowInsert (tenant isolation)", () => {
  it("stamps organization_id and business_id from membership scope only", () => {
    const result = buildFlowInsert(scopeA, { name: "  Pedir adelanto  " });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payload).toEqual({
      organization_id: "org_a",
      business_id: "biz_a",
      name: "Pedir adelanto",
    });
  });

  it("rechaza nombre vacío", () => {
    expect(buildFlowInsert(scopeA, { name: "   " }).ok).toBe(false);
  });
});

describe("buildFlowUpdate", () => {
  it("normaliza el nombre", () => {
    const result = buildFlowUpdate({ name: " Cierre " });
    expect(result).toEqual({ ok: true, payload: { name: "Cierre" } });
  });
});

describe("buildStepInsert", () => {
  it("acepta solo texto", () => {
    const result = buildStepInsert(scopeA, {
      flowId: "flow_1",
      position: 0,
      bodyText: "Hola, te paso el Yape",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payload.organization_id).toBe("org_a");
    expect(result.payload.business_id).toBe("biz_a");
    expect(result.payload.body_text).toBe("Hola, te paso el Yape");
    expect(result.payload.media_path).toBeNull();
  });

  it("acepta solo imagen", () => {
    const result = buildStepInsert(scopeA, {
      flowId: "flow_1",
      mediaKind: "image",
      mediaPath: "org/biz/flow/step/foto.jpg",
      mediaMime: "image/jpeg",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payload.media_kind).toBe("image");
    expect(result.payload.body_text).toBeNull();
  });

  it("acepta texto + video", () => {
    const result = buildStepInsert(scopeA, {
      flowId: "flow_1",
      bodyText: "Así llega el pedido",
      mediaKind: "video",
      mediaPath: "org/biz/flow/step/clip.mp4",
      mediaMime: "video/mp4",
    });
    expect(result.ok).toBe(true);
  });

  it("acepta varios archivos y deja el primero en las columnas del paso", () => {
    const result = buildStepInsert(scopeA, {
      flowId: "flow_1",
      bodyText: "Fotos del kit",
      mediaItems: [
        {
          kind: "image",
          path: "org/biz/flow/step/foto1.jpg",
          mime: "image/jpeg",
        },
        {
          kind: "video",
          path: "org/biz/flow/step/clip.mp4",
          mime: "video/mp4",
        },
        {
          kind: "image",
          path: "org/biz/flow/step/foto2.jpg",
          mime: "image/jpeg",
        },
      ],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.payload.media_kind).toBe("image");
    expect(result.payload.media_path).toBe("org/biz/flow/step/foto1.jpg");
    expect(result.payload.body_text).toBe("Fotos del kit");
  });

  it("rechaza paso vacío", () => {
    const result = buildStepInsert(scopeA, { flowId: "flow_1" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatch(/texto, una imagen o un video/i);
  });
});

describe("buildStepUpdate", () => {
  it("permite quitar media si queda texto", () => {
    const result = buildStepUpdate({
      bodyText: "Solo texto",
      mediaKind: null,
      mediaPath: null,
      mediaMime: null,
    });
    expect(result.ok).toBe(true);
  });
});

describe("moveStepOrder", () => {
  const ids = ["a", "b", "c"];

  it("sube un paso", () => {
    expect(moveStepOrder(ids, "b", "up")).toEqual({
      ok: true,
      orderedIds: ["b", "a", "c"],
    });
  });

  it("baja un paso", () => {
    expect(moveStepOrder(ids, "b", "down")).toEqual({
      ok: true,
      orderedIds: ["a", "c", "b"],
    });
  });

  it("no mueve el primero hacia arriba", () => {
    expect(moveStepOrder(ids, "a", "up").ok).toBe(false);
  });
});
