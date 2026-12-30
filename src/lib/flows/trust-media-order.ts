import { isMediaKind, type MediaKind } from "@/lib/flows/media";

export type TrustMediaSourceFile = {
  kind: MediaKind;
  mime: string | null;
  path: string;
};

export type TrustMediaSourceStep = {
  id: string;
  position: number;
  bodyText: string | null;
  mediaKind: string | null;
  mediaPath: string | null;
  mediaMime: string | null;
  files: Array<{
    position: number;
    kind: string;
    path: string;
    mime: string | null;
  }>;
};

export type OrderedTrustMedia = {
  kind: MediaKind;
  mime: string;
  path: string;
  filename: string;
  caption: string | null;
};

function defaultMime(kind: MediaKind, mime: string | null): string {
  const trimmed = (mime ?? "").trim();
  if (trimmed) return trimmed;
  return kind === "image" ? "image/jpeg" : "video/mp4";
}

function filesForStep(step: TrustMediaSourceStep): TrustMediaSourceFile[] {
  const fromTable = [...step.files]
    .filter((file) => isMediaKind(file.kind) && file.path.trim())
    .sort((a, b) => a.position - b.position)
    .map((file) => ({
      kind: file.kind as MediaKind,
      mime: file.mime,
      path: file.path,
    }));
  if (fromTable.length > 0) return fromTable;

  if (
    step.mediaPath &&
    isMediaKind(step.mediaKind) &&
    step.mediaPath.trim()
  ) {
    return [
      {
        kind: step.mediaKind,
        mime: step.mediaMime,
        path: step.mediaPath,
      },
    ];
  }
  return [];
}

/**
 * Orden de envío: pasos por position, y dentro de cada paso los archivos
 * en el orden en que se subieron. El texto del paso va como pie del primer archivo.
 */
export function orderTrustMediaForSend(
  steps: readonly TrustMediaSourceStep[],
): OrderedTrustMedia[] {
  const orderedSteps = [...steps].sort((a, b) => a.position - b.position);
  const result: OrderedTrustMedia[] = [];

  for (const step of orderedSteps) {
    const files = filesForStep(step);
    files.forEach((file, index) => {
      result.push({
        kind: file.kind,
        mime: defaultMime(file.kind, file.mime),
        path: file.path,
        filename: file.path.split("/").pop() ?? "archivo",
        caption: index === 0 ? step.bodyText : null,
      });
    });
  }

  return result;
}
