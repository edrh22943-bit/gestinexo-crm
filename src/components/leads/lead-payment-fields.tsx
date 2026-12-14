"use client";

import {
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
  computeBalanceDue,
  type PaymentStatus,
} from "@/lib/leads/payment";
import { formatLeadAmount } from "@/lib/leads/amount";
import { useState } from "react";

export type LeadPaymentDefaults = {
  amount?: number | string | null;
  depositAmount?: number | string | null;
  paymentStatus?: PaymentStatus | string | null;
  paymentProofUrl?: string | null;
  shalomGuide?: string | null;
  shalomKey?: string | null;
  shalomTracking?: string | null;
};

/**
 * Campos de pago Yape + Shalom opcionales para crear/editar oportunidad.
 */
export function LeadPaymentFields({
  defaults,
  compact = false,
}: {
  defaults?: LeadPaymentDefaults;
  compact?: boolean;
}) {
  const [amount, setAmount] = useState(
    defaults?.amount == null || defaults.amount === ""
      ? ""
      : String(defaults.amount),
  );
  const [deposit, setDeposit] = useState(
    defaults?.depositAmount == null || defaults.depositAmount === ""
      ? ""
      : String(defaults.depositAmount),
  );

  const balance = computeBalanceDue(amount, deposit);
  const colSpan = compact ? "sm:col-span-5" : "sm:col-span-2";

  return (
    <>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Monto total (S/)</span>
        <input
          name="amount"
          type="text"
          inputMode="decimal"
          placeholder="0.00"
          autoComplete="off"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="gx-input"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Adelanto Yape (S/)</span>
        <input
          name="depositAmount"
          type="text"
          inputMode="decimal"
          placeholder="20.00"
          autoComplete="off"
          value={deposit}
          onChange={(e) => setDeposit(e.target.value)}
          className="gx-input"
        />
      </label>
      <div className={`flex flex-col gap-1.5 text-sm ${compact ? "" : ""}`}>
        <span className="font-medium text-gx-ink">Saldo pendiente</span>
        <p className="gx-input bg-gx-surface/60 text-gx-muted">
          {balance == null ? "—" : formatLeadAmount(balance)}
        </p>
      </div>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Estado de pago</span>
        <select
          name="paymentStatus"
          defaultValue={defaults?.paymentStatus ?? "pendiente_adelanto"}
          className="gx-input"
        >
          {PAYMENT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {PAYMENT_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </label>
      <label className={`flex flex-col gap-1.5 text-sm ${colSpan}`}>
        <span className="font-medium text-gx-ink">
          URL pantallazo adelanto
        </span>
        <input
          name="paymentProofUrl"
          type="url"
          inputMode="url"
          placeholder="https://… (link del pantallazo)"
          defaultValue={defaults?.paymentProofUrl ?? ""}
          className="gx-input"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Guía Shalom (opcional)</span>
        <input
          name="shalomGuide"
          type="text"
          defaultValue={defaults?.shalomGuide ?? ""}
          className="gx-input"
          autoComplete="off"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-gx-ink">Clave Shalom (opcional)</span>
        <input
          name="shalomKey"
          type="text"
          defaultValue={defaults?.shalomKey ?? ""}
          className="gx-input"
          autoComplete="off"
        />
      </label>
      <label className={`flex flex-col gap-1.5 text-sm ${colSpan}`}>
        <span className="font-medium text-gx-ink">
          Tracking Shalom (opcional)
        </span>
        <input
          name="shalomTracking"
          type="text"
          defaultValue={defaults?.shalomTracking ?? ""}
          className="gx-input"
          autoComplete="off"
        />
      </label>
    </>
  );
}
