"use client";

import { useActionState } from "react";
import {
  savePaymentAccountsAction,
  type PaymentAccountsActionState,
} from "@/app/(dashboard)/pagos/actions";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type PaymentAccountDetails,
  type PaymentMethodId,
} from "@/lib/payments/accounts";

const initial: PaymentAccountsActionState = {};

function fieldValue(
  accounts: PaymentAccountDetails[],
  method: PaymentMethodId,
  key: "holderName" | "accountNumber" | "cci",
): string {
  return accounts.find((row) => row.method === method)?.[key] ?? "";
}

export function PaymentAccountsForm({
  accounts,
  disabled,
}: {
  accounts: PaymentAccountDetails[];
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState(
    savePaymentAccountsAction,
    initial,
  );

  return (
    <form action={action} className="flex flex-col gap-5">
      {PAYMENT_METHODS.map((method) => {
        const label = PAYMENT_METHOD_LABELS[method];
        const isYape = method === "yape";
        return (
          <section key={method} className="gx-panel grid gap-3 p-4 sm:p-5">
            <h2 className="font-display text-lg font-semibold text-gx-ink">
              {label}
            </h2>
            <label className="flex flex-col gap-1.5 text-sm">
              <span>{isYape ? "Nombre" : "Titular"}</span>
              <input
                name={`${method}_holder`}
                defaultValue={fieldValue(accounts, method, "holderName")}
                disabled={disabled || pending}
                className="gx-input"
                autoComplete="off"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm">
              <span>{isYape ? "Número de Yape" : "Número de cuenta"}</span>
              <input
                name={`${method}_account`}
                defaultValue={fieldValue(accounts, method, "accountNumber")}
                disabled={disabled || pending}
                className="gx-input"
                autoComplete="off"
                inputMode={isYape ? "tel" : "numeric"}
              />
            </label>
            {isYape ? null : (
              <label className="flex flex-col gap-1.5 text-sm">
                <span>CCI (opcional)</span>
                <input
                  name={`${method}_cci`}
                  defaultValue={fieldValue(accounts, method, "cci")}
                  disabled={disabled || pending}
                  className="gx-input"
                  autoComplete="off"
                  inputMode="numeric"
                />
              </label>
            )}
          </section>
        );
      })}

      {state.error ? (
        <p className="text-sm text-gx-danger" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.success ? (
        <p className="text-sm text-gx-brand-deep" role="status">
          {state.success}
        </p>
      ) : null}

      <div>
        <button
          type="submit"
          disabled={disabled || pending}
          className="gx-btn-primary"
        >
          {pending ? "Guardando…" : "Guardar datos de pago"}
        </button>
      </div>
    </form>
  );
}
