"use client";

import { useState } from "react";

export function CopyMessageButton({ text }: { text: string | null }) {
  const [copied, setCopied] = useState(false);
  const value = (text ?? "").trim();

  if (!value) {
    return (
      <p className="text-xs text-gx-muted">
        Este paso no tiene texto para copiar. Abre o descarga el archivo y
        envíalo por WhatsApp.
      </p>
    );
  }

  return (
    <button
      type="button"
      className="gx-btn-primary"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? "Mensaje copiado" : "Copiar mensaje"}
    </button>
  );
}
