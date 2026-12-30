"use server";

import { revalidatePath } from "next/cache";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import {
  PAYMENT_METHODS,
  parsePaymentAccountForm,
  type PaymentMethodId,
} from "@/lib/payments/accounts";
import {
  PAYMENT_ACCOUNTS_SCHEMA_MISSING_MESSAGE,
  isMissingPaymentAccountsSchemaError,
} from "@/lib/payments/schema";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";

export type PaymentAccountsActionState = {
  error?: string;
  success?: string;
};

function schemaOrCrmError(error: unknown): string {
  if (isMissingPaymentAccountsSchemaError(error)) {
    return PAYMENT_ACCOUNTS_SCHEMA_MISSING_MESSAGE;
  }
  return toUserFacingCrmError(error, "payment_account");
}

function readField(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function savePaymentAccountsAction(
  prev: PaymentAccountsActionState,
  formData: FormData,
): Promise<PaymentAccountsActionState> {
  void prev;
  const membership = await requireActiveMembership();
  const filter = toTenantFilter(membership);
  const supabase = await createClient();
  const now = new Date().toISOString();

  for (const method of PAYMENT_METHODS) {
    const parsed = parsePaymentAccountForm({
      method,
      holderName: readField(formData, `${method}_holder`),
      accountNumber: readField(formData, `${method}_account`),
      cci: readField(formData, `${method}_cci`),
    });
    if (!parsed.ok) {
      return { error: parsed.error };
    }

    const { error } = await supabase.from("business_payment_accounts").upsert(
      {
        organization_id: filter.organization_id,
        business_id: filter.business_id,
        method: parsed.value.method as PaymentMethodId,
        holder_name: parsed.value.holderName,
        account_number: parsed.value.accountNumber,
        cci: parsed.value.cci,
        updated_at: now,
      },
      { onConflict: "business_id,method" },
    );
    if (error) {
      return { error: schemaOrCrmError(error) };
    }
  }

  revalidatePath("/pagos");
  revalidatePath("/whatsapp");
  return { success: "Datos de pago guardados." };
}
