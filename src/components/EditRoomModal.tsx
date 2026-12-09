"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  FileText,
  Home,
  Receipt,
  ShieldAlert,
  User,
  X,
  Zap,
} from "lucide-react";
import {
  markInvoicePaidAction,
  updateRoomAndLeaseAction,
} from "@/app/actions";
import {
  calculateEndDateIso,
  formatBillingMonth,
  formatCurrency,
  formatShortDate,
  getTodayIso,
} from "@/lib/billing";
import type {
  DashboardRoomCard,
  IdType,
  PaymentMethod,
  RoomStatus,
  StatusOverride,
} from "@/types/database";

interface EditRoomModalProps {
  card: DashboardRoomCard | null;
  onClose: () => void;
  onSaved: (roomNumber: string) => void;
  onMarkedPaid: (payload: {
    roomId: number;
    roomNumber: string;
    invoiceId: string;
    paymentId: string;
    amountPaid: number;
    paymentDate: string;
    method: PaymentMethod;
    notes: string;
  }) => void;
}

export function EditRoomModal({
  card,
  onClose,
  onSaved,
  onMarkedPaid,
}: EditRoomModalProps) {
  const [roomNumber, setRoomNumber] = useState("");
  const [roomStatus, setRoomStatus] = useState<RoomStatus>("occupied");
  const [baseRent, setBaseRent] = useState("0");
  const [statusOverride, setStatusOverride] = useState<StatusOverride>("auto");

  // Tenant fields
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [idType, setIdType] = useState<IdType>("passport");
  const [idNumber, setIdNumber] = useState("");
  const [notes, setNotes] = useState("");

  // Contract fields
  const [monthlyRent, setMonthlyRent] = useState("0");
  const [monthlyDueDay, setMonthlyDueDay] = useState("1");
  const [startDate, setStartDate] = useState(getTodayIso());
  const [durationMonths, setDurationMonths] = useState<6 | 12>(12);

  // Current invoice & balance adjustment fields
  const [invoiceRent, setInvoiceRent] = useState("0");
  const [extraFees, setExtraFees] = useState("0");
  const [desiredBalance, setDesiredBalance] = useState("0");

  // Baseline invoice values for accurate balance-adjustment delta calculation
  const [baseInvRent, setBaseInvRent] = useState(0);
  const [baseInvExtra, setBaseInvExtra] = useState(0);

  const [saving, setSaving] = useState(false);
  const [markingPaid, setMarkingPaid] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!card) return;
    setRoomNumber(card.room.room_number);
    setRoomStatus(card.room.status);
    setBaseRent(String(card.room.base_rent));
    setStatusOverride(card.statusOverride ?? "auto");

    setFullName(card.tenant?.full_name ?? "");
    setPhone(card.tenant?.phone ?? "");
    setIdType(card.tenant?.id_type ?? "passport");
    setIdNumber(card.tenant?.id_number ?? "");
    setNotes(card.tenant?.notes ?? "");

    setMonthlyRent(String(card.contract?.monthly_rent ?? card.room.base_rent));
    setMonthlyDueDay(String(card.contract?.monthly_due_day ?? 1));
    setStartDate(card.contract?.start_date?.slice(0, 10) ?? getTodayIso());
    setDurationMonths(card.contract?.duration_months ?? 12);

    const initRent =
      card.currentInvoice?.rent_amount ??
      card.contract?.monthly_rent ??
      card.room.base_rent;
    const initExtra = card.currentInvoice?.extra_fees ?? 0;
    const initPaid = card.currentInvoice?.total_paid ?? 0;
    const initRemaining = Math.max(
      0,
      Math.round((initRent + initExtra - initPaid) * 100) / 100
    );

    setBaseInvRent(initRent);
    setBaseInvExtra(initExtra);
    setInvoiceRent(String(initRent));
    setExtraFees(String(initExtra));
    setDesiredBalance(String(initRemaining));
    setError(null);
  }, [card]);

  if (!card) return null;

  const showLeaseFields = roomStatus === "occupied";
  const hasExistingTenant = Boolean(card.tenant);
  const hasExistingInvoice = Boolean(card.currentInvoice);
  const paidSoFar = card.currentInvoice?.total_paid ?? 0;
  const originalRemaining = Math.max(
    0,
    Math.round((baseInvRent + baseInvExtra - paidSoFar) * 100) / 100
  );

  const previewEndDate = /^\d{4}-\d{2}-\d{2}$/.test(startDate)
    ? formatShortDate(calculateEndDateIso(startDate, durationMonths))
    : "—";
  const previewTotalDue =
    Math.round(((Number(invoiceRent) || 0) + (Number(extraFees) || 0)) * 100) /
    100;
  const previewRemaining = Math.max(
    0,
    Math.round((previewTotalDue - paidSoFar) * 100) / 100
  );
  const balanceDelta =
    Math.round((previewRemaining - originalRemaining) * 100) / 100;

  function handleDesiredBalanceChange(rawVal: string) {
    setDesiredBalance(rawVal);
    if (rawVal.trim() === "") return;
    const targetRemaining = Number(rawVal);
    if (!Number.isFinite(targetRemaining) || targetRemaining < 0) return;

    // Target total_due = paidSoFar + targetRemaining
    const diff =
      Math.round((targetRemaining - originalRemaining) * 100) / 100;

    if (diff >= 0) {
      // Add fee to extra_fees
      const nextExtra = Math.round((baseInvExtra + diff) * 100) / 100;
      setInvoiceRent(String(baseInvRent));
      setExtraFees(String(nextExtra));
    } else {
      // Credit: reduce extra_fees first down to 0, then reduce rent_amount down to 0
      const creditNeeded = Math.abs(diff);
      const extraReduction = Math.min(baseInvExtra, creditNeeded);
      const nextExtra =
        Math.round((baseInvExtra - extraReduction) * 100) / 100;
      const remainingCredit =
        Math.round((creditNeeded - extraReduction) * 100) / 100;
      const nextRent = Math.max(
        0,
        Math.round((baseInvRent - remainingCredit) * 100) / 100
      );
      setExtraFees(String(nextExtra));
      setInvoiceRent(String(nextRent));
    }
  }

  function handleInvoiceRentChange(val: string) {
    setInvoiceRent(val);
    const r = Number(val) || 0;
    const e = Number(extraFees) || 0;
    const nextRem = Math.max(0, Math.round((r + e - paidSoFar) * 100) / 100);
    setDesiredBalance(String(nextRem));
  }

  function handleExtraFeesChange(val: string) {
    setExtraFees(val);
    const r = Number(invoiceRent) || 0;
    const e = Number(val) || 0;
    const nextRem = Math.max(0, Math.round((r + e - paidSoFar) * 100) / 100);
    setDesiredBalance(String(nextRem));
  }

  async function handleQuickMarkPaid() {
    if (!card || !card.currentInvoice) return;
    setError(null);
    setMarkingPaid(true);

    const res = await markInvoicePaidAction({
      invoiceId: card.currentInvoice.invoice_id,
      roomId: card.room.id,
    });

    setMarkingPaid(false);
    if (!res.ok || !res.data) {
      setError(res.error ?? "Unable to mark invoice as paid.");
      return;
    }

    onMarkedPaid({
      roomId: card.room.id,
      roomNumber: card.room.room_number,
      invoiceId: card.currentInvoice.invoice_id,
      ...res.data,
    });
    onClose();
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!card) return;
    setError(null);

    if (showLeaseFields && (!fullName.trim() || !idNumber.trim())) {
      setError(
        "Tenant full name and ID/Passport number are required when room status is Occupied."
      );
      return;
    }

    setSaving(true);
    const res = await updateRoomAndLeaseAction({
      roomId: card.room.id,
      roomNumber,
      roomStatus,
      baseRent: Number(baseRent),
      statusOverride: showLeaseFields ? statusOverride : "auto",
      tenant:
        showLeaseFields || hasExistingTenant
          ? {
              id: card.tenant?.id,
              fullName,
              phone,
              idType,
              idNumber,
              notes,
            }
          : null,
      contract: showLeaseFields
        ? {
            id: card.contract?.id,
            monthlyRent: Number(monthlyRent),
            monthlyDueDay: Number(monthlyDueDay),
            startDate,
            durationMonths,
          }
        : null,
      invoice: showLeaseFields
        ? {
            id: card.currentInvoice?.invoice_id,
            rentAmount: Number(invoiceRent),
            extraFees: Number(extraFees),
          }
        : null,
    });
    setSaving(false);

    if (!res.ok) {
      setError(res.error ?? "Failed to save room and lease details.");
      return;
    }

    onSaved(roomNumber.trim() || card.room.room_number);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Edit Room ${card.room.room_number} and Lease`}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Edit Room &amp; Lease — Room {card.room.room_number}
            </h2>
            <p className="text-xs text-slate-500">
              Settle rent in one click, lock status overrides, or update room,
              tenant, lease, and balance details.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form
          id="edit-room-lease-form"
          onSubmit={handleSubmit}
          className="flex-1 space-y-5 overflow-y-auto px-6 py-5"
        >
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Quick Actions Section */}
          {showLeaseFields && card.currentInvoice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-900">
                    <Zap className="h-3.5 w-3.5 text-emerald-600" />
                    Quick Actions
                  </div>
                  <p className="mt-0.5 text-xs text-emerald-800 tabular-nums">
                    {card.currentInvoice.balance_due > 0
                      ? `Remaining balance for ${formatBillingMonth(
                          card.currentInvoice.billing_month
                        )}: ${formatCurrency(card.currentInvoice.balance_due)}`
                      : `${formatBillingMonth(
                          card.currentInvoice.billing_month
                        )} is already paid in full ($0 remaining).`}
                  </p>
                </div>

                {card.currentInvoice.balance_due > 0 ? (
                  <button
                    type="button"
                    disabled={markingPaid || saving}
                    onClick={handleQuickMarkPaid}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {markingPaid
                      ? "Settling..."
                      : `Mark Current Month as Fully Paid (${formatCurrency(
                          card.currentInvoice.balance_due
                        )})`}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Paid in Full
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Section 1: Room & Status Override */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-700">
              <Home className="h-3.5 w-3.5 text-slate-500" />
              Room &amp; Status
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Room Number
                </label>
                <input
                  type="text"
                  required
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Occupancy
                </label>
                <select
                  value={roomStatus}
                  onChange={(e) => setRoomStatus(e.target.value as RoomStatus)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value="occupied">Occupied</option>
                  <option value="vacant">Vacant</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Base Rent ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={baseRent}
                  onChange={(e) => setBaseRent(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              {showLeaseFields && (
                <div>
                  <label className="flex items-center gap-1 text-xs font-semibold text-slate-700">
                    <ShieldAlert className="h-3 w-3 text-slate-400" />
                    Status Override
                  </label>
                  <select
                    value={statusOverride}
                    onChange={(e) =>
                      setStatusOverride(e.target.value as StatusOverride)
                    }
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="auto">Auto</option>
                    <option value="paid">Force Paid</option>
                    <option value="overdue">Force Overdue</option>
                    <option value="partial">Force Partial</option>
                  </select>
                </div>
              )}
            </div>

            {showLeaseFields && statusOverride !== "auto" && (
              <p className="mt-2.5 text-xs text-slate-600">
                Status badge is manually locked to{" "}
                <strong className="capitalize">{statusOverride}</strong>. Switch
                back to <strong>Auto</strong> to resume automatic calculation.
              </p>
            )}

            {roomStatus !== "occupied" && card.contract && (
              <p className="mt-2.5 text-xs text-amber-800">
                Setting this room to{" "}
                <span className="font-semibold capitalize">{roomStatus}</span>{" "}
                will close the active lease while keeping invoice history
                preserved.
              </p>
            )}
          </div>

          {/* Section 2: Tenant */}
          {showLeaseFields && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-700">
                <User className="h-3.5 w-3.5 text-slate-500" />
                Tenant Information
                {!hasExistingTenant && (
                  <span className="rounded-md bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold normal-case text-slate-700">
                    New Tenant
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Somchai Prasert"
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+66 81-234-5678"
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    ID Type
                  </label>
                  <select
                    value={idType}
                    onChange={(e) => setIdType(e.target.value as IdType)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="passport">Passport</option>
                    <option value="national_id">National ID</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    ID Number
                  </label>
                  <input
                    type="text"
                    required
                    value={idNumber}
                    onChange={(e) => setIdNumber(e.target.value)}
                    placeholder="e.g. PA8839201"
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Notes
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Payment preferences, parking slot, emergency contact..."
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Section 3: Lease / Contract */}
          {showLeaseFields && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-700">
                  <FileText className="h-3.5 w-3.5 text-slate-500" />
                  Lease / Contract
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                  <Calendar className="h-3 w-3" />
                  Ends {previewEndDate}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Monthly Rent ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={monthlyRent}
                    onChange={(e) => setMonthlyRent(e.target.value)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Due Day (1–31)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    required
                    value={monthlyDueDay}
                    onChange={(e) => setMonthlyDueDay(e.target.value)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Duration (Months)
                  </label>
                  <select
                    value={durationMonths}
                    onChange={(e) =>
                      setDurationMonths(Number(e.target.value) as 6 | 12)
                    }
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value={6}>6 Months</option>
                    <option value={12}>12 Months</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Section 4: Current Invoice & Adjust Current Balance */}
          {showLeaseFields && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-700">
                  <Receipt className="h-3.5 w-3.5 text-slate-500" />
                  Current Invoice
                  {card.currentInvoice && (
                    <span className="font-normal normal-case text-slate-500">
                      ({formatBillingMonth(card.currentInvoice.billing_month)})
                    </span>
                  )}
                </div>
                <span className="text-xs font-bold text-slate-900 tabular-nums">
                  Total Due: {formatCurrency(previewTotalDue)} · Paid:{" "}
                  <span className="text-emerald-700">
                    {formatCurrency(paidSoFar)}
                  </span>
                </span>
              </div>

              {/* Adjust Current Balance directly */}
              <div className="mb-3.5 rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="adjust-current-balance"
                    className="text-xs font-semibold text-slate-800"
                  >
                    Adjust Current Balance ($)
                  </label>
                  {balanceDelta !== 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        balanceDelta > 0
                          ? "bg-amber-50 text-amber-800"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {balanceDelta > 0
                        ? `+${formatCurrency(balanceDelta)} fee added`
                        : `-${formatCurrency(Math.abs(balanceDelta))} credit applied`}
                    </span>
                  )}
                </div>
                <input
                  id="adjust-current-balance"
                  type="number"
                  step="0.01"
                  min="0"
                  value={desiredBalance}
                  onChange={(e) => handleDesiredBalanceChange(e.target.value)}
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-slate-50/60 px-3 py-2 text-sm font-bold tabular-nums text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Type the exact remaining balance you want — automatically
                  applies a credit or fee to the current invoice below.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Adjusted Rent for Current Month ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={invoiceRent}
                    onChange={(e) => handleInvoiceRentChange(e.target.value)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Extra Utility / Maintenance Fees ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={extraFees}
                    onChange={(e) => handleExtraFeesChange(e.target.value)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>
              {!hasExistingInvoice && (
                <p className="mt-2 text-[11px] text-slate-500">
                  Saving will automatically generate this month&apos;s invoice
                  using the values above.
                </p>
              )}
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="edit-room-lease-form"
            disabled={saving || markingPaid}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
          >
            <CheckCircle2 className="h-4 w-4" />
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
