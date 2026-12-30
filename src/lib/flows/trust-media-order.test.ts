import { describe, expect, it } from "vitest";
import { orderTrustMediaForSend } from "./trust-media-order";

describe("orderTrustMediaForSend", () => {
  it("envía todos los archivos de cada paso en el orden de subida", () => {
    const ordered = orderTrustMediaForSend([
      {
        id: "step-2",
        position: 1,
        bodyText: "Segundo paso",
        mediaKind: "image",
        mediaPath: "legacy-ignored.jpg",
        mediaMime: "image/jpeg",
        files: [
          {
            position: 1,
            kind: "video",
            path: "org/biz/flow/step2/clip.mp4",
            mime: "video/mp4",
          },
          {
            position: 0,
            kind: "image",
            path: "org/biz/flow/step2/foto.jpg",
            mime: "image/jpeg",
          },
        ],
      },
      {
        id: "step-1",
        position: 0,
        bodyText: "Primer paso",
        mediaKind: null,
        mediaPath: null,
        mediaMime: null,
        files: [
          {
            position: 0,
            kind: "image",
            path: "org/biz/flow/step1/a.jpg",
            mime: "image/jpeg",
          },
          {
            position: 1,
            kind: "image",
            path: "org/biz/flow/step1/b.jpg",
            mime: "image/jpeg",
          },
        ],
      },
    ]);

    expect(ordered.map((item) => item.filename)).toEqual([
      "a.jpg",
      "b.jpg",
      "foto.jpg",
      "clip.mp4",
    ]);
    expect(ordered[0]?.caption).toBe("Primer paso");
    expect(ordered[1]?.caption).toBeNull();
    expect(ordered[2]?.caption).toBe("Segundo paso");
    expect(ordered[3]?.caption).toBeNull();
  });

  it("usa el archivo único del paso si aún no hay filas de varios archivos", () => {
    const ordered = orderTrustMediaForSend([
      {
        id: "step-1",
        position: 0,
        bodyText: "Mira el pedido",
        mediaKind: "image",
        mediaPath: "org/biz/flow/step1/unica.jpg",
        mediaMime: "image/jpeg",
        files: [],
      },
    ]);
    expect(ordered).toHaveLength(1);
    expect(ordered[0]?.path).toBe("org/biz/flow/step1/unica.jpg");
    expect(ordered[0]?.caption).toBe("Mira el pedido");
  });

  it("no corta el envío a 6 archivos", () => {
    const files = Array.from({ length: 8 }, (_, i) => ({
      position: i,
      kind: "image",
      path: `org/biz/flow/step1/f${i}.jpg`,
      mime: "image/jpeg",
    }));
    const ordered = orderTrustMediaForSend([
      {
        id: "step-1",
        position: 0,
        bodyText: null,
        mediaKind: "image",
        mediaPath: "org/biz/flow/step1/f0.jpg",
        mediaMime: "image/jpeg",
        files,
      },
    ]);
    expect(ordered).toHaveLength(8);
    expect(ordered.map((item) => item.filename)).toEqual(
      files.map((file) => file.path.split("/").pop()),
    );
  });
});
