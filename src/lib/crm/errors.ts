/**
 * Maps PostgREST / Postgres errors from contacts & leads CRUD to Spanish UI copy.
 */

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
  return "Error desconocido";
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

const FK_RESTRICT_RE =
  /foreign key|violates foreign key|still referenced|is still referenced|restrict/i;

const UNIQUE_RE = /duplicate key|unique constraint|already exists/i;

const RLS_RE =
  /row-level security|rls|violates row-level security|permission denied|forbidden for role/i;

const NOT_NULL_RE = /null value in column|not-null constraint/i;

const CHECK_RE = /check constraint|violates check/i;

export type CrmEntity =
  | "contact"
  | "lead"
  | "stage"
  | "pipeline"
  | "flow"
  | "flow_step"
  | "conversation"
  | "payment_account";

function entityLabel(entity: CrmEntity): string {
  switch (entity) {
    case "lead":
      return "oportunidad";
    case "stage":
      return "etapa";
    case "pipeline":
      return "embudo";
    case "flow":
      return "flujo";
    case "flow_step":
      return "paso";
    case "conversation":
      return "conversación";
    case "payment_account":
      return "dato de pago";
    default:
      return "contacto";
  }
}

export function toUserFacingCrmError(
  error: unknown,
  entity: CrmEntity = "contact",
): string {
  const raw = rawMessage(error);
  const code = rawCode(error);
  const label = entityLabel(entity);

  if (code === "23503" || FK_RESTRICT_RE.test(raw)) {
    if (entity === "contact") {
      return "No se puede eliminar el contacto: tiene oportunidades vinculadas. Elimina o reasigna esas oportunidades primero.";
    }
    if (entity === "stage") {
      return "No se puede eliminar la etapa: hay oportunidades vinculadas. Mueve esas oportunidades primero.";
    }
    return "No se puede guardar la oportunidad: el contacto, embudo o etapa no es válido.";
  }

  if (code === "23505" || UNIQUE_RE.test(raw)) {
    if (entity === "stage") {
      return "Ya existe una etapa con ese nombre en el embudo.";
    }
    return `Ya existe un ${label} con esos datos.`;
  }

  if (code === "42501" || RLS_RE.test(raw)) {
    return `No tienes permiso para esta acción sobre el ${label}.`;
  }

  if (code === "23502" || NOT_NULL_RE.test(raw)) {
    return `Faltan datos obligatorios del ${label}.`;
  }

  if (code === "23514" || CHECK_RE.test(raw)) {
    if (entity === "flow_step") {
      return "Cada paso necesita texto, una imagen o un video.";
    }
    return `Los datos del ${label} no cumplen las reglas del negocio.`;
  }

  if (/jwt|not authenticated|invalid claim/i.test(raw)) {
    return "Tu sesión expiró. Vuelve a iniciar sesión.";
  }

  // Keep already-Spanish product messages as-is.
  if (/[áéíóúñ¿¡]|obligatorio|válido|encontrado|permiso/i.test(raw)) {
    return raw;
  }

  return `No se pudo completar la acción sobre el ${label}. Inténtalo de nuevo.`;
}
