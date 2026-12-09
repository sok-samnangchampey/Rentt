"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Edit3,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { deletePaymentAction, updatePaymentAction } from "@/app/actions";
import {
  formatBillingMonth,
  formatCurrency,
  formatShortDate,
} from "@/lib/billing";
import type {
  DashboardRoomCard,
  InvoiceWithPayments,
  Payment,
  PaymentMethod,
} from "@/types/database";

const METHOD_LABELS: Record<PaymentMethod, string> = {
  bank_transfer: "Bank Transfer",
  cash: "Cash",
  other: "Other",
};

const STATUS_BADGE = {
  paid: "border-emerald-200 bg-emerald-50 text-emerald-700",
  overdue: "border-red-200 bg-red-50 text-red-700",
  partial: "border-amber-200 bg-amber-50 text-amber-800",
  unpaid: "border-slate-200 bg-slate-100 text-slate-700",
} as const;

interface RoomLedgerModalProps {
  card: DashboardRoomCard | null;
  onClose: () => void;
  onOpenLogPayment: (invoice: InvoiceWithPayments) => void;
  onPaymentUpdated: (payload: {
    roomId: number;
    invoiceId: string;
    payment: Payment;
  }) => void;
  onPaymentDeleted: (payload: {
    roomId: number;
    invoiceId: string;
    paymentId: string;
  }) => void;
}

export function RoomLedgerModal({
  card,
  onClose,
  onOpenLogPayment,
  onPaymentUpdated,
  onPaymentDeleted,
}: RoomLedgerModalProps) {
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editMethod, setEditMethod] = useState<PaymentMethod>("bank_transfer");
  const [editNotes, setEditNotes] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!card) return null;

  function startEdit(payment: Payment) {
    setError(null);
    setEditingPaymentId(payment.id);
    setEditAmount(String(payment.amount_paid));
    setEditDate(payment.payment_date.slice(0, 10));
    setEditMethod(payment.method);
    setEditNotes(payment.notes ?? "");
  }

  function cancelEdit() {
    setEditingPaymentId(null);
    setError(null);
  }

  async function saveEdit(invoiceId: string, original: Payment) {
    if (!card) return;
    setError(null);

    const parsedAmount = Number(editAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Payment amount must be greater than 0.");
      return;
    }

    setBusyId(original.id);
    const res = await updatePaymentAction({
      paymentId: original.id,
      roomId: card.room.id,
      amountPaid: parsedAmount,
      paymentDate: editDate,
      method: editMethod,
      notes: editNotes,
    });
    setBusyId(null);

    if (!res.ok) {
      setError(res.error ?? "Failed to update payment.");
      return;
    }

    setEditingPaymentId(null);
    onPaymentUpdated({
      roomId: card.room.id,
      invoiceId,
      payment: {
        ...original,
        amount_paid: parsedAmount,
        payment_date: editDate,
        method: editMethod,
        notes: editNotes.trim() || null,
      },
    });
  }

  async function handleDelete(invoiceId: string, paymentId: string) {
    if (!card) return;
    setError(null);
    setBusyId(paymentId);

    const res = await deletePaymentAction({
      paymentId,
      roomId: card.room.id,
    });
    setBusyId(null);

    if (!res.ok) {
      setError(res.error ?? "Failed to delete payment.");
      return;
    }

    if (editingPaymentId === paymentId) {
      setEditingPaymentId(null);
    }
    onPaymentDeleted({
      roomId: card.room.id,
      invoiceId,
      paymentId,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2.5 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Ledger for Room ${card.room.room_number}`}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                Room {card.room.room_number}
              </span>
              <span className="text-sm font-bold text-slate-900">
                {card.tenant ? card.tenant.full_name : "Vacant Room"}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Edit or delete logged payments — balances and room urgency update
              immediately.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/rooms/${card.room.id}`}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Full Room Page
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close ledger modal"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {card.invoices.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center text-sm text-slate-600">
              No monthly invoices found for Room {card.room.room_number}.
              <div className="mt-3">
                <Link
                  href={`/rooms/${card.room.id}`}
                  className="text-xs font-semibold text-slate-900 underline underline-offset-4"
                >
                  Go to Room {card.room.room_number} to create an invoice or
                  assign a tenant
                </Link>
              </div>
            </div>
          ) : (
            card.invoices.map((inv) => (
              <div
                key={inv.invoice_id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                {/* Invoice header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {formatBillingMonth(inv.billing_month)}
                      </span>
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize ${
                          STATUS_BADGE[inv.payment_status]
                        }`}
                      >
                        {inv.payment_status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      Due {formatShortDate(inv.due_date)} · Rent{" "}
                      {formatCurrency(inv.rent_amount)}
                      {inv.extra_fees > 0
                        ? ` + Fees ${formatCurrency(inv.extra_fees)}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-4 text-right text-xs tabular-nums">
                      <div>
                        <span className="block text-[10px] text-slate-500">
                          Total
                        </span>
                        <span className="font-bold text-slate-900">
                          {formatCurrency(inv.total_due)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-500">
                          Paid
                        </span>
                        <span className="font-bold text-emerald-700">
                          {formatCurrency(inv.total_paid)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-500">
                          Remaining
                        </span>
                        <span
                          className={`font-bold ${
                            inv.balance_due > 0
                              ? "text-red-600"
                              : "text-slate-500"
                          }`}
                        >
                          {formatCurrency(inv.balance_due)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenLogPayment(inv)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Log Payment
                    </button>
                  </div>
                </div>

                {/* Payment rows (scrolls horizontally on narrow screens inside container) */}
                <div className="w-full overflow-x-auto">
                  {inv.payments.length === 0 ? (
                    <p className="px-4 py-4 text-xs text-slate-500">
                      No payments logged for this invoice yet.
                    </p>
                  ) : (
                    <table className="w-full min-w-[520px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/40 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          <th className="px-4 py-2">Date</th>
                          <th className="px-3 py-2">Amount</th>
                          <th className="px-3 py-2">Method</th>
                          <th className="px-3 py-2">Notes</th>
                          <th className="px-4 py-2 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {inv.payments.map((p) => {
                          const isEditing = editingPaymentId === p.id;
                          const isBusy = busyId === p.id;

                          if (isEditing) {
                            return (
                              <tr key={p.id} className="bg-amber-50/40">
                                <td className="px-4 py-2.5">
                                  <input
                                    type="date"
                                    value={editDate}
                                    onChange={(e) => setEditDate(e.target.value)}
                                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                                  />
                                </td>
                                <td className="px-3 py-2.5">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    value={editAmount}
                                    onChange={(e) =>
                                      setEditAmount(e.target.value)
                                    }
                                    className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                                  />
                                </td>
                                <td className="px-3 py-2.5">
                                  <select
                                    value={editMethod}
                                    onChange={(e) =>
                                      setEditMethod(
                                        e.target.value as PaymentMethod
                                      )
                                    }
                                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                                  >
                                    <option value="bank_transfer">
                                      Bank Transfer
                                    </option>
                                    <option value="cash">Cash</option>
                                    <option value="other">Other</option>
                                  </select>
                                </td>
                                <td className="px-3 py-2.5">
                                  <input
                                    type="text"
                                    value={editNotes}
                                    onChange={(e) =>
                                      setEditNotes(e.target.value)
                                    }
                                    placeholder="Optional notes..."
                                    className="w-full min-w-[130px] rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                                  />
                                </td>
                                <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={cancelEdit}
                                      disabled={isBusy}
                                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => saveEdit(inv.invoice_id, p)}
                                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                                    >
                                      {isBusy ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <Check className="h-3 w-3" />
                                      )}
                                      Save
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          }

                          return (
                            <tr
                              key={p.id}
                              className="transition hover:bg-slate-50/70"
                            >
                              <td className="px-4 py-3 font-medium text-slate-700 whitespace-nowrap">
                                {formatShortDate(p.payment_date)}
                              </td>
                              <td className="px-3 py-3 font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                                +{formatCurrency(p.amount_paid)}
                              </td>
                              <td className="px-3 py-3 whitespace-nowrap">
                                <span className="inline-flex rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                  {METHOD_LABELS[p.method]}
                                </span>
                              </td>
                              <td className="px-3 py-3 text-slate-500">
                                {p.notes || "—"}
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => startEdit(p)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100"
                                  >
                                    <Edit3 className="h-3 w-3" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      handleDelete(inv.invoice_id, p.id)
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                                  >
                                    {isBusy ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <Trash2 className="h-3 w-3" />
                                    )}
                                    Delete
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3.5 text-xs">
          <span className="text-slate-600 tabular-nums">
            Total Remaining Balance:{" "}
            <strong
              className={
                card.remainingBalance > 0 ? "text-red-600" : "text-emerald-700"
              }
            >
              {formatCurrency(card.remainingBalance)}
            </strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
