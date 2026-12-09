"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  CreditCard,
  FileText,
  X,
} from "lucide-react";
import { logPaymentAction } from "@/app/actions";
import {
  formatBillingMonth,
  formatCurrency,
  formatShortDate,
  getTodayIso,
} from "@/lib/billing";
import type { InvoiceBalance, PaymentMethod } from "@/types/database";

export interface LogPaymentTarget {
  roomId: number;
  roomNumber: string;
  tenantName: string;
  invoice: InvoiceBalance;
}

interface LogPaymentDrawerProps {
  target: LogPaymentTarget | null;
  onClose: () => void;
  onSuccess: (payload: {
    invoiceId: string;
    roomId: number;
    amountPaid: number;
    paymentDate: string;
    method: PaymentMethod;
    notes: string | null;
    paymentId: string;
  }) => void;
}

export function LogPaymentDrawer({
  target,
  onClose,
  onSuccess,
}: LogPaymentDrawerProps) {
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(getTodayIso());
  const [method, setMethod] = useState<PaymentMethod>("bank_transfer");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (target) {
      setAmount(
        target.invoice.balance_due > 0
          ? String(Number(target.invoice.balance_due.toFixed(2)))
          : ""
      );
      setPaymentDate(getTodayIso());
      setMethod("bank_transfer");
      setNotes("");
      setError(null);
    }
  }, [target]);

  if (!target) return null;

  const { invoice, roomNumber, tenantName, roomId } = target;
  const parsedAmount = Number(amount);
  const projectedPaid =
    invoice.total_paid + (Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0);
  const projectedRemaining = Math.max(0, invoice.total_due - projectedPaid);
  const progressPct =
    invoice.total_due > 0
      ? Math.min(100, Math.round((projectedPaid / invoice.total_due) * 100))
      : 100;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError("Enter a valid payment amount greater than 0.");
      return;
    }

    setSubmitting(true);
    const res = await logPaymentAction({
      invoiceId: invoice.invoice_id,
      roomId,
      amountPaid: numAmount,
      paymentDate,
      method,
      notes,
    });
    setSubmitting(false);

    if (!res.ok || !res.data) {
      setError(res.error ?? "Failed to record payment.");
      return;
    }

    onSuccess({
      invoiceId: invoice.invoice_id,
      roomId,
      amountPaid: numAmount,
      paymentDate,
      method,
      notes: notes.trim() || null,
      paymentId: res.data.paymentId,
    });
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Log Payment for Room ${roomNumber}`}
    >
      {/* Click outside to close */}
      <div className="flex-1" onClick={onClose} />

      <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                Room {roomNumber}
              </span>
              <span className="text-xs font-medium text-slate-500">
                {formatBillingMonth(invoice.billing_month)}
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              Log Payment — {tenantName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Invoice Summary */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Invoice Due {formatShortDate(invoice.due_date)}</span>
              <span className="font-medium capitalize text-slate-700">
                Status: {invoice.payment_status}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-white p-2.5 border border-slate-200/80">
                <p className="text-[11px] font-medium text-slate-500">Total Due</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                  {formatCurrency(invoice.total_due)}
                </p>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-slate-200/80">
                <p className="text-[11px] font-medium text-slate-500">Paid So Far</p>
                <p className="mt-0.5 text-sm font-bold text-emerald-700 tabular-nums">
                  {formatCurrency(invoice.total_paid)}
                </p>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-slate-200/80">
                <p className="text-[11px] font-medium text-slate-500">Remaining</p>
                <p className="mt-0.5 text-sm font-bold text-red-600 tabular-nums">
                  {formatCurrency(invoice.balance_due)}
                </p>
              </div>
            </div>

            {/* Live progress bar */}
            <div className="mt-3">
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>After this payment ({progressPct}%)</span>
                <span className="font-semibold tabular-nums">
                  {projectedRemaining === 0
                    ? "Settled in full"
                    : `${formatCurrency(projectedRemaining)} left`}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    projectedRemaining === 0 ? "bg-emerald-500" : "bg-amber-500"
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Form */}
          <form id="log-payment-form" onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="payment-amount"
                  className="block text-sm font-medium text-slate-700"
                >
                  Payment Amount ($)
                </label>
                {invoice.balance_due > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setAmount(
                          String(Number((invoice.balance_due / 2).toFixed(2)))
                        )
                      }
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      50%
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAmount(
                          String(Number(invoice.balance_due.toFixed(2)))
                        )
                      }
                      className="rounded-md border border-slate-900 bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                    >
                      Full ({formatCurrency(invoice.balance_due)})
                    </button>
                  </div>
                )}
              </div>
              <input
                id="payment-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 200.00"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base font-semibold text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
              <p className="mt-1 text-xs text-slate-500">
                Any partial installment is supported and added to this month&apos;s ledger.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="payment-date"
                  className="flex items-center gap-1.5 text-sm font-medium text-slate-700"
                >
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  Payment Date
                </label>
                <input
                  id="payment-date"
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                />
              </div>

              <div>
                <label
                  htmlFor="payment-method"
                  className="flex items-center gap-1.5 text-sm font-medium text-slate-700"
                >
                  <CreditCard className="h-3.5 w-3.5 text-slate-400" />
                  Method
                </label>
                <select
                  id="payment-method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                >
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cash">Cash</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="payment-notes"
                className="flex items-center gap-1.5 text-sm font-medium text-slate-700"
              >
                <FileText className="h-3.5 w-3.5 text-slate-400" />
                Notes (Optional)
              </label>
              <textarea
                id="payment-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Partial cash installment #2, transfer ref #8821"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          </form>
        </div>

        {/* Drawer Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="log-payment-form"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting ? (
              "Saving..."
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Record Payment
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
