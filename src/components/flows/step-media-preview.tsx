export function StepMediaPreview({
  kind,
  url,
  mime,
}: {
  kind: "image" | "video" | null;
  url: string | null;
  mime: string | null;
}) {
  if (!kind || !url) {
    if (kind) {
      return (
        <p className="text-sm text-gx-muted">
          No se pudo cargar la vista previa del archivo.
        </p>
      );
    }
    return null;
  }

  if (kind === "image") {
    return (
      // Signed URLs are remote and short-lived; next/image is not needed here.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt="Vista previa de la imagen del paso"
        className="max-h-64 w-full rounded-lg border border-gx-line object-contain bg-gx-surface"
      />
    );
  }

  return (
    <video
      src={url}
      controls
      preload="metadata"
      className="max-h-64 w-full rounded-lg border border-gx-line bg-black"
    >
      {mime ? <source src={url} type={mime} /> : null}
      Tu navegador no puede reproducir este video.
    </video>
  );
}
