function rawMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
  ) {
    return (error as { message: string }).message;
  }
  return "";
}

function rawCode(error: unknown): string | undefined {
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    typeof (error as { code: unknown }).code === "string"
  ) {
    return (error as { code: string }).code;
  }
  return undefined;
}

/** Tablas WhatsApp o columna is_active aún no aplicadas en Supabase. */
export function isMissingWhatsAppSchemaError(error: unknown): boolean {
  const raw = rawMessage(error);
  const code = rawCode(error);
  if (code === "42P01" || code === "PGRST205" || code === "42703") return true;
  if (
    /whatsapp_connections|whatsapp_conversations|whatsapp_messages|is_active|media_path|media_mime|payment_proof_path|shalom_agency|\bcity\b/i.test(
      raw,
    )
  ) {
    return /does not exist|schema cache|Could not find|not found|column/i.test(
      raw,
    );
  }
  return /Could not find the table/i.test(raw);
}
