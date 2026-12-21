import { describe, expect, it } from "vitest";
import {
  buildMediaObjectPath,
  classifyMediaMime,
  mediaPathBelongsToTenant,
  sanitizeFileName,
  validateMediaFile,
} from "./media";

const ORG = "11111111-1111-4111-8111-111111111111";
const BIZ = "22222222-2222-4222-8222-222222222222";
const FLOW = "33333333-3333-4333-8333-333333333333";
const STEP = "44444444-4444-4444-8444-444444444444";
const UNIQ = "55555555-5555-4555-8555-555555555555";

describe("validateMediaFile", () => {
  it("acepta imagen jpeg dentro del límite", () => {
    const result = validateMediaFile({
      mime: "image/jpeg",
      size: 1024,
      name: "foto.jpg",
    });
    expect(result).toEqual({ ok: true, kind: "image", mime: "image/jpeg" });
  });

  it("acepta video mp4 dentro del límite", () => {
    const result = validateMediaFile({
      mime: "video/mp4",
      size: 2_000_000,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.kind).toBe("video");
  });

  it("rechaza MIME no permitido", () => {
    const result = validateMediaFile({
      mime: "application/pdf",
      size: 100,
    });
    expect(result.ok).toBe(false);
  });

  it("infiere MIME por extensión si el navegador no lo envía", () => {
    const result = validateMediaFile({
      mime: "",
      size: 2048,
      name: "lentes.MP4",
    });
    expect(result).toEqual({ ok: true, kind: "video", mime: "video/mp4" });
  });

  it("rechaza imagen mayor a 5 MB", () => {
    const result = validateMediaFile({
      mime: "image/png",
      size: 5 * 1024 * 1024 + 1,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatch(/5 MB/);
  });

  it("rechaza video mayor a 16 MB", () => {
    const result = validateMediaFile({
      mime: "video/mp4",
      size: 16 * 1024 * 1024 + 1,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatch(/16 MB/);
  });
});

describe("classifyMediaMime", () => {
  it("clasifica imagen y video", () => {
    expect(classifyMediaMime("image/webp")).toBe("image");
    expect(classifyMediaMime("video/webm")).toBe("video");
    expect(classifyMediaMime("text/plain")).toBeNull();
  });
});

describe("buildMediaObjectPath", () => {
  it("arma ruta con tenant y sanitiza el nombre", () => {
    const result = buildMediaObjectPath({
      organizationId: ORG,
      businessId: BIZ,
      flowId: FLOW,
      stepId: STEP,
      fileName: "../mi foto (1).jpg",
      uniqueId: UNIQ,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.path.startsWith(`${ORG}/${BIZ}/${FLOW}/${STEP}/`)).toBe(true);
    expect(result.path).toContain(UNIQ);
    expect(result.path).not.toContain("..");
    expect(mediaPathBelongsToTenant(result.path, ORG, BIZ)).toBe(true);
    expect(
      mediaPathBelongsToTenant(
        result.path,
        "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        BIZ,
      ),
    ).toBe(false);
  });

  it("rechaza ids que no son UUID", () => {
    const result = buildMediaObjectPath({
      organizationId: "org_a",
      businessId: BIZ,
      flowId: FLOW,
      stepId: STEP,
      fileName: "a.jpg",
      uniqueId: UNIQ,
    });
    expect(result.ok).toBe(false);
  });
});

describe("sanitizeFileName", () => {
  it("quita rutas y caracteres raros", () => {
    expect(sanitizeFileName("C:\\\\tmp\\\\lentes.png")).toBe("lentes.png");
    expect(sanitizeFileName("")).toBe("archivo");
  });
});
