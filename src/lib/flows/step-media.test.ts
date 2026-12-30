import { describe, expect, it } from "vitest";
import {
  firstStepMediaFields,
  MAX_STEP_MEDIA_FILES,
  planStepMediaUpdate,
  readMediaFiles,
  readRemoveMediaIds,
} from "./step-media";

function fakeFile(name: string, type: string, size = 32): File {
  return new File([new Uint8Array(size)], name, { type });
}

describe("readMediaFiles", () => {
  it("lee varios archivos del mismo campo en el orden de selección", () => {
    const form = new FormData();
    form.append("media", fakeFile("uno.jpg", "image/jpeg"));
    form.append("media", fakeFile("dos.mp4", "video/mp4"));
    form.append("media", fakeFile("tres.png", "image/png"));
    const files = readMediaFiles(form);
    expect(files.map((file) => file.name)).toEqual([
      "uno.jpg",
      "dos.mp4",
      "tres.png",
    ]);
  });

  it("ignora el campo vacío", () => {
    const form = new FormData();
    form.append("media", fakeFile("vacio.jpg", "image/jpeg", 0));
    expect(readMediaFiles(form)).toEqual([]);
  });
});

describe("planStepMediaUpdate", () => {
  const existing = [
    {
      id: "m1",
      stepId: "step",
      position: 0,
      kind: "image" as const,
      path: "a.jpg",
      mime: "image/jpeg",
    },
    {
      id: "m2",
      stepId: "step",
      position: 1,
      kind: "video" as const,
      path: "b.mp4",
      mime: "video/mp4",
    },
  ];

  it("conserva los archivos que no se quitaron y agrega los nuevos al final", () => {
    const planned = planStepMediaUpdate({
      existing,
      removeIds: ["m1"],
      uploaded: [
        { kind: "image", path: "c.jpg", mime: "image/jpeg" },
        { kind: "image", path: "d.jpg", mime: "image/jpeg" },
      ],
    });
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.kept.map((item) => item.id)).toEqual(["m2"]);
    expect(planned.removed.map((item) => item.id)).toEqual(["m1"]);
    expect(planned.next.map((item) => item.path)).toEqual([
      "b.mp4",
      "c.jpg",
      "d.jpg",
    ]);
    expect(firstStepMediaFields(planned.next).mediaPath).toBe("b.mp4");
  });

  it("rechaza más archivos que el tope del paso", () => {
    const uploaded = Array.from({ length: MAX_STEP_MEDIA_FILES }, (_, i) => ({
      kind: "image" as const,
      path: `n${i}.jpg`,
      mime: "image/jpeg",
    }));
    const planned = planStepMediaUpdate({
      existing,
      removeIds: [],
      uploaded,
    });
    expect(planned.ok).toBe(false);
  });
});

describe("readRemoveMediaIds", () => {
  it("lee los ids marcados para quitar", () => {
    const form = new FormData();
    form.append("removeMediaId", "m1");
    form.append("removeMediaId", "m2");
    expect(readRemoveMediaIds(form)).toEqual(["m1", "m2"]);
  });
});
