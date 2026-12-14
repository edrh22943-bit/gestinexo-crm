import { parseAmount } from "@/lib/leads/amount";
import {
  parseDepositAmount,
  parseOptionalText,
  parsePaymentProofUrl,
  parsePaymentStatus,
  type PaymentStatus,
} from "@/lib/leads/payment";
import { assertTenantScope, type TenantScope } from "@/lib/tenant/scope";

export type LeadWriteInput = {
  title: string;
  contactId: string;
  pipelineId: string;
  stageId: string;
  amount?: string | number | null;
  depositAmount?: string | number | null;
  paymentStatus?: string | null;
  paymentProofUrl?: string | null;
  shalomGuide?: string | null;
  shalomKey?: string | null;
  shalomTracking?: string | null;
};

export type LeadInsertPayload = {
  organization_id: string;
  business_id: string;
  contact_id: string;
  pipeline_id: string;
  stage_id: string;
  title: string;
  amount: number | null;
  deposit_amount: number | null;
  payment_status: PaymentStatus;
  payment_proof_url: string | null;
  shalom_guide: string | null;
  shalom_key: string | null;
  shalom_tracking: string | null;
};

export type LeadUpdatePayload = {
  title: string;
  contact_id: string;
  pipeline_id: string;
  stage_id: string;
  amount: number | null;
  deposit_amount: number | null;
  payment_status: PaymentStatus;
  payment_proof_url: string | null;
  shalom_guide: string | null;
  shalom_key: string | null;
  shalom_tracking: string | null;
};

type PaymentFields = {
  amount: number | null;
  deposit_amount: number | null;
  payment_status: PaymentStatus;
  payment_proof_url: string | null;
  shalom_guide: string | null;
  shalom_key: string | null;
  shalom_tracking: string | null;
};

function parsePaymentFields(
  input: LeadWriteInput,
): { ok: true; fields: PaymentFields } | { ok: false; error: string } {
  const amount = parseAmount(input.amount);
  if (!amount.ok) return amount;

  const deposit = parseDepositAmount(input.depositAmount);
  if (!deposit.ok) return deposit;

  const status = parsePaymentStatus(input.paymentStatus);
  if (!status.ok) return status;

  const proof = parsePaymentProofUrl(input.paymentProofUrl);
  if (!proof.ok) return proof;

  const guide = parseOptionalText(input.shalomGuide, "Guía Shalom");
  if (!guide.ok) return guide;

  const key = parseOptionalText(input.shalomKey, "Clave Shalom");
  if (!key.ok) return key;

  const tracking = parseOptionalText(input.shalomTracking, "Tracking Shalom");
  if (!tracking.ok) return tracking;

  return {
    ok: true,
    fields: {
      amount: amount.amount,
      deposit_amount: deposit.amount,
      payment_status: status.status ?? "pendiente_adelanto",
      payment_proof_url: proof.url,
      shalom_guide: guide.text,
      shalom_key: key.text,
      shalom_tracking: tracking.text,
    },
  };
}

/**
 * Builds a lead insert using tenant ids from membership only.
 */
export function buildLeadInsert(
  scope: TenantScope,
  input: LeadWriteInput,
): { ok: true; payload: LeadInsertPayload } | { ok: false; error: string } {
  const tenant = assertTenantScope(scope);
  const title = input.title.trim();
  if (!title) {
    return { ok: false, error: "El título es obligatorio" };
  }
  if (!input.contactId || !input.pipelineId || !input.stageId) {
    return {
      ok: false,
      error: "Contacto, embudo y etapa son obligatorios",
    };
  }

  const payment = parsePaymentFields(input);
  if (!payment.ok) return payment;

  return {
    ok: true,
    payload: {
      organization_id: tenant.organizationId,
      business_id: tenant.businessId,
      contact_id: input.contactId,
      pipeline_id: input.pipelineId,
      stage_id: input.stageId,
      title,
      ...payment.fields,
    },
  };
}

export function buildLeadUpdate(
  input: LeadWriteInput,
): { ok: true; payload: LeadUpdatePayload } | { ok: false; error: string } {
  const title = input.title.trim();
  if (!title) {
    return { ok: false, error: "El título es obligatorio" };
  }
  if (!input.contactId || !input.pipelineId || !input.stageId) {
    return {
      ok: false,
      error: "Contacto, embudo y etapa son obligatorios",
    };
  }

  const payment = parsePaymentFields(input);
  if (!payment.ok) return payment;

  return {
    ok: true,
    payload: {
      title,
      contact_id: input.contactId,
      pipeline_id: input.pipelineId,
      stage_id: input.stageId,
      ...payment.fields,
    },
  };
}
