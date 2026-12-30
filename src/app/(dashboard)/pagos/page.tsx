import { PaymentAccountsForm } from "@/components/payments/payment-accounts-form";
import { requireActiveMembership } from "@/lib/auth/membership";
import { toUserFacingCrmError } from "@/lib/crm/errors";
import {
  emptyPaymentAccount,
  isPaymentMethodId,
  PAYMENT_METHODS,
  type PaymentAccountDetails,
} from "@/lib/payments/accounts";
import {
  PAYMENT_ACCOUNTS_SCHEMA_MISSING_MESSAGE,
  isMissingPaymentAccountsSchemaError,
} from "@/lib/payments/schema";
import { createClient } from "@/lib/supabase/server";
import { toTenantFilter } from "@/lib/tenant/scope";

export const instant = false;

export default async function PaymentAccountsPage() {
  const membership = await requireActiveMembership();
  const filter = toTenantFilter(membership);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("business_payment_accounts")
    .select("method, holder_name, account_number, cci")
    .eq("organization_id", filter.organization_id)
    .eq("business_id", filter.business_id);

  const schemaMissing = Boolean(
    error && isMissingPaymentAccountsSchemaError(error),
  );
  const accounts: PaymentAccountDetails[] = PAYMENT_METHODS.map((method) => {
    const row = (data ?? []).find(
      (item) => isPaymentMethodId(item.method) && item.method === method,
    );
    if (!row) return emptyPaymentAccount(method);
    return {
      method,
      holderName: row.holder_name,
      accountNumber: row.account_number,
      cci: row.cci,
    };
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-gx-ink">
          Datos de pago
        </h1>
        <p className="mt-1 text-sm text-gx-muted">
          Guarda aquí Yape, BCP y Banco de la Nación. El CRM solo envía un medio
          cuando el cliente lo elige y esos datos ya están guardados.
        </p>
      </div>

      {schemaMissing ? (
        <p
          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
          role="alert"
        >
          {PAYMENT_ACCOUNTS_SCHEMA_MISSING_MESSAGE}
        </p>
      ) : error ? (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          role="alert"
        >
          {toUserFacingCrmError(error, "payment_account")}
        </p>
      ) : null}

      <PaymentAccountsForm accounts={accounts} disabled={schemaMissing} />
    </div>
  );
}
