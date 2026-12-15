/**
 * Validación razonable Perú: DNI (8 dígitos) o CE/pasaporte (8–12 alfanum).
 * Vacío → null (contacto nullable). No exige documento al guardar.
 */

export const DOCUMENT_PLACEHOLDER_REJECT = "00000000";

export function normalizeDocumentNumber(
  value: string | null | undefined,
):
  | { ok: true; document: string | null }
  | { ok: false; error: string } {
  const trimmed = (value ?? "").trim().toUpperCase();
  if (!trimmed) {
    return { ok: true, document: null };
  }

  // DNI Perú: exactamente 8 dígitos.
  if (/^\d{8}$/.test(trimmed)) {
    return { ok: true, document: trimmed };
  }

  // Solo dígitos pero no 8 → mensaje claro.
  if (/^\d+$/.test(trimmed)) {
    return {
      ok: false,
      error: "El DNI debe tener exactamente 8 dígitos",
    };
  }

  // CE / pasaporte: 8–12 alfanuméricos.
  if (/^[A-Z0-9]{8,12}$/.test(trimmed)) {
    return { ok: true, document: trimmed };
  }

  return {
    ok: false,
    error:
      "Documento inválido: usa DNI (8 dígitos) o CE/pasaporte (8–12 letras/números)",
  };
}

/**
 * Exige documento válido para encolar Shalom (contacto o override del panel).
 * Rechaza vacío y el placeholder histórico 00000000.
 */
export function requireDocumentForShalom(
  value: string | null | undefined,
): { ok: true; document: string } | { ok: false; error: string } {
  const normalized = normalizeDocumentNumber(value);
  if (!normalized.ok) {
    return normalized;
  }
  if (!normalized.document) {
    return {
      ok: false,
      error:
        "Falta DNI/documento del contacto. Complétalo en el contacto o en el panel Shalom.",
    };
  }
  if (normalized.document === DOCUMENT_PLACEHOLDER_REJECT) {
    return {
      ok: false,
      error:
        "Indica un DNI/documento real (no uses 00000000). Guárdalo en el contacto o en el panel.",
    };
  }
  return { ok: true, document: normalized.document };
}
