"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  DoorOpen,
  Edit3,
  FilePlus2,
  Phone,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import {
  assignTenantContractAction,
  deletePaymentAction,
  moveOutAction,
  renewContractAction,
  updatePaymentAction,
  upsertInvoiceAction,
} from "@/app/actions";
import {
  LogPaymentDrawer,
  type LogPaymentTarget,
} from "@/components/LogPaymentDrawer";
import { RowActionMenu } from "@/components/RowActionMenu";
import {
  calculateEndDateIso,
  formatBillingMonth,
  formatCurrency,
  formatIsoDateUtc,
  formatOrdinal,
  formatShortDate,
  getClampedDueDate,
  getContractHealth,
  getTodayIso,
  parseIsoDate,
} from "@/lib/billing";
import type {
  InvoiceWithPayments,
  Payment,
  PaymentMethod,
  RoomDetailData,
} from "@/types/database";

interface RoomDetailClientProps {
  data: RoomDetailData;
}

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

export function RoomDetailClient({ data }: RoomDetailClientProps) {
  const router = useRouter();
  const { room, activeContract, pastContracts, invoices, allTenants } = data;
  const todayIso = getTodayIso();

  const contractHealth = getContractHealth(activeContract, todayIso);

  // Expanded invoice rows (expand first invoice by default for immediate visibility)
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() =>
    invoices[0] ? { [invoices[0].invoice_id]: true } : {}
  );
  const [drawerTarget, setDrawerTarget] = useState<LogPaymentTarget | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Modals
  const [showRenewModal, setShowRenewModal] = useState(false);
  const [showMoveOutModal, setShowMoveOutModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [invoiceModalState, setInvoiceModalState] = useState<{
    mode: "create" | "edit";
    invoice?: InvoiceWithPayments;
  } | null>(null);

  // Renew form state
  const [renewDuration, setRenewDuration] = useState<6 | 12>(
    activeContract?.duration_months ?? 12
  );
  const [renewStartDate, setRenewStartDate] = useState(todayIso);
  const [renewRent, setRenewRent] = useState(
    String(activeContract?.monthly_rent ?? room.base_rent)
  );
  const [renewDueDay, setRenewDueDay] = useState(
    String(activeContract?.monthly_due_day ?? 1)
  );
  const [renewDeposit, setRenewDeposit] = useState(
    String(activeContract?.deposit_amount ?? room.base_rent * 2)
  );
  const [submitting, setSubmitting] = useState(false);

  // Assign tenant form state
  const [assignTenantId, setAssignTenantId] = useState(allTenants[0]?.id ?? "");
  const [assignDuration, setAssignDuration] = useState<6 | 12>(12);
  const [assignStartDate, setAssignStartDate] = useState(todayIso);
  const [assignRent, setAssignRent] = useState(String(room.base_rent));
  const [assignDueDay, setAssignDueDay] = useState("1");
  const [assignDeposit, setAssignDeposit] = useState(
    String(room.base_rent * 2)
  );

  // Invoice create/edit form state
  const [invBillingMonth, setInvBillingMonth] = useState(todayIso.slice(0, 7));
  const [invDueDate, setInvDueDate] = useState(todayIso);
  const [invRentAmount, setInvRentAmount] = useState(
    String(activeContract?.monthly_rent ?? room.base_rent)
  );
  const [invExtraFees, setInvExtraFees] = useState("0");

  // Inline payment edit state
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [editPayAmount, setEditPayAmount] = useState("");
  const [editPayDate, setEditPayDate] = useState("");
  const [editPayMethod, setEditPayMethod] =
    useState<PaymentMethod>("bank_transfer");
  const [editPayNotes, setEditPayNotes] = useState("");
  const [paymentSavingId, setPaymentSavingId] = useState<string | null>(null);

  function notify(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 4000);
  }

  function toggleExpand(invoiceId: string) {
    setExpandedIds((prev) => ({ ...prev, [invoiceId]: !prev[invoiceId] }));
  }

  function openCreateInvoiceModal() {
    if (!activeContract) return;
    const now = parseIsoDate(todayIso);
    const defaultMonth = `${now.getUTCFullYear()}-${String(
      now.getUTCMonth() + 1
    ).padStart(2, "0")}`;
    const defaultDue = formatIsoDateUtc(
      getClampedDueDate(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        activeContract.monthly_due_day
      )
    );
    setInvBillingMonth(defaultMonth);
    setInvDueDate(defaultDue);
    setInvRentAmount(String(activeContract.monthly_rent));
    setInvExtraFees("0");
    setActionError(null);
    setInvoiceModalState({ mode: "create" });
  }

  function openEditInvoiceModal(inv: InvoiceWithPayments) {
    setInvBillingMonth(inv.billing_month.slice(0, 7));
    setInvDueDate(inv.due_date.slice(0, 10));
    setInvRentAmount(String(inv.rent_amount));
    setInvExtraFees(String(inv.extra_fees));
    setActionError(null);
    setInvoiceModalState({ mode: "edit", invoice: inv });
  }

  function handleBillingMonthChange(ym: string) {
    setInvBillingMonth(ym);
    if (activeContract && ym.length === 7) {
      const [y, m] = ym.split("-").map(Number);
      if (y && m) {
        setInvDueDate(
          formatIsoDateUtc(
            getClampedDueDate(y, m - 1, activeContract.monthly_due_day)
          )
        );
      }
    }
  }

  async function handleRenewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeContract) return;
    setActionError(null);
    setSubmitting(true);

    const res = await renewContractAction({
      roomId: room.id,
      oldContractId: activeContract.id,
      tenantId: activeContract.tenant_id,
      startDate: renewStartDate,
      durationMonths: renewDuration,
      monthlyDueDay: Number(renewDueDay),
      monthlyRent: Number(renewRent),
      depositAmount: Number(renewDeposit),
    });

    setSubmitting(false);
    if (!res.ok) {
      setActionError(res.error ?? "Unable to renew contract.");
      return;
    }

    setShowRenewModal(false);
    notify("Contract renewed successfully.");
    router.refresh();
  }

  async function handleMoveOutConfirm() {
    if (!activeContract) return;
    setActionError(null);
    setSubmitting(true);

    const res = await moveOutAction({
      roomId: room.id,
      contractId: activeContract.id,
    });

    setSubmitting(false);
    if (!res.ok) {
      setActionError(res.error ?? "Unable to process move out.");
      return;
    }

    setShowMoveOutModal(false);
    notify(`Room ${room.room_number} marked as vacant.`);
    router.refresh();
  }

  async function handleAssignSubmit(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setSubmitting(true);

    const res = await assignTenantContractAction({
      roomId: room.id,
      tenantId: assignTenantId,
      startDate: assignStartDate,
      durationMonths: assignDuration,
      monthlyDueDay: Number(assignDueDay),
      monthlyRent: Number(assignRent),
      depositAmount: Number(assignDeposit),
    });

    setSubmitting(false);
    if (!res.ok) {
      setActionError(res.error ?? "Unable to create contract.");
      return;
    }

    setShowAssignModal(false);
    notify(`New contract started for Room ${room.room_number}.`);
    router.refresh();
  }

  async function handleInvoiceSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeContract && !invoiceModalState?.invoice) return;
    setActionError(null);
    setSubmitting(true);

    const contractId =
      invoiceModalState?.invoice?.contract_id ?? activeContract!.id;

    const res = await upsertInvoiceAction({
      invoiceId: invoiceModalState?.invoice?.invoice_id,
      roomId: room.id,
      contractId,
      billingMonth: invBillingMonth,
      dueDate: invDueDate,
      rentAmount: Number(invRentAmount),
      extraFees: Number(invExtraFees),
    });

    setSubmitting(false);
    if (!res.ok) {
      setActionError(res.error ?? "Unable to save invoice.");
      return;
    }

    const mode = invoiceModalState?.mode;
    setInvoiceModalState(null);
    notify(mode === "edit" ? "Invoice updated." : "Monthly invoice created.");
    router.refresh();
  }

  function startEditPayment(payment: Payment) {
    setActionError(null);
    setEditingPaymentId(payment.id);
    setEditPayAmount(String(payment.amount_paid));
    setEditPayDate(payment.payment_date.slice(0, 10));
    setEditPayMethod(payment.method);
    setEditPayNotes(payment.notes ?? "");
  }

  async function handleSaveEditPayment(paymentId: string) {
    setActionError(null);
    const parsed = Number(editPayAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setActionError("Payment amount must be greater than 0.");
      return;
    }
    setPaymentSavingId(paymentId);
    const res = await updatePaymentAction({
      paymentId,
      roomId: room.id,
      amountPaid: parsed,
      paymentDate: editPayDate,
      method: editPayMethod,
      notes: editPayNotes,
    });
    setPaymentSavingId(null);

    if (!res.ok) {
      setActionError(res.error ?? "Unable to update payment.");
      return;
    }
    setEditingPaymentId(null);
    notify("Payment updated.");
    router.refresh();
  }

  async function handleDeletePayment(paymentId: string) {
    setPaymentSavingId(paymentId);
    const res = await deletePaymentAction({ paymentId, roomId: room.id });
    setPaymentSavingId(null);
    if (!res.ok) {
      setActionError(res.error ?? "Unable to delete payment.");
      return;
    }
    if (editingPaymentId === paymentId) setEditingPaymentId(null);
    notify("Payment entry removed.");
    router.refresh();
  }

  const totalOpenBalance = invoices.reduce(
    (sum, inv) => sum + Number(inv.balance_due),
    0
  );

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Clean Page Header: Breadcrumb + Title Left, Single Primary CTA Right */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/rooms"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Rooms
          </Link>
          <div className="mt-1.5 flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Room {room.room_number}
            </h1>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                room.status === "occupied"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : room.status === "maintenance"
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-slate-200 bg-slate-100 text-slate-600"
              }`}
            >
              {room.status}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Base rent {formatCurrency(room.base_rent)}/mo
            {totalOpenBalance > 0 && (
              <>
                {" · "}
                <span className="font-medium text-red-600">
                  {formatCurrency(totalOpenBalance)} open balance
                </span>
              </>
            )}
          </p>
        </div>

        {activeContract ? (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => {
                setRenewDuration(activeContract.duration_months);
                setRenewStartDate(todayIso);
                setRenewRent(String(activeContract.monthly_rent));
                setRenewDueDay(String(activeContract.monthly_due_day));
                setRenewDeposit(String(activeContract.deposit_amount));
                setActionError(null);
                setShowRenewModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              <RefreshCw className="h-4 w-4" />
              Renew Contract
            </button>
            <RowActionMenu
              label={`Room ${room.room_number} actions`}
              items={[
                {
                  label: "Create Invoice",
                  icon: <FilePlus2 className="h-3.5 w-3.5 text-slate-400" />,
                  onClick: openCreateInvoiceModal,
                },
                {
                  label: "Move Out Tenant",
                  icon: <DoorOpen className="h-3.5 w-3.5" />,
                  tone: "danger",
                  onClick: () => {
                    setActionError(null);
                    setShowMoveOutModal(true);
                  },
                },
              ]}
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setShowAssignModal(true);
            }}
            className="inline-flex items-center gap-1.5 self-start rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 sm:self-auto"
          >
            <UserPlus className="h-4 w-4" />
            Assign Tenant
          </button>
        )}
      </div>

      {toast && (
        <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {toast}
        </div>
      )}

      {/* Active Contract Card OR Vacant Card */}
      {activeContract ? (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {/* Urgency Alert Banner if Holdover or Expiring */}
          {contractHealth.status === "holdover" && (
            <div className="flex flex-col gap-2 border-b border-red-200 bg-red-50 px-5 py-3 text-sm text-red-900 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                <span className="font-semibold">
                  Expired - Holdover ({contractHealth.daysDelta} days past{" "}
                  {formatShortDate(activeContract.end_date)})
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setShowRenewModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Renew Now
              </button>
            </div>
          )}

          {contractHealth.status === "expiring" && (
            <div className="flex flex-col gap-2 border-b border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 shrink-0 text-amber-600" />
                <span className="font-semibold">
                  Contract expiring in {contractHealth.daysDelta} days (ends{" "}
                  {formatShortDate(activeContract.end_date)})
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setShowRenewModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Renew Contract
              </button>
            </div>
          )}

          <div className="p-5 sm:p-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Active Contract
                  </span>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700">
                    {activeContract.duration_months}-Month Lease
                  </span>
                  {contractHealth.status === "active" && (
                    <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                      {contractHealth.daysDelta} days remaining
                    </span>
                  )}
                </div>

                <h2 className="mt-2 text-xl font-bold text-slate-900">
                  {activeContract.tenant.full_name}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  {activeContract.tenant.phone && (
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      {activeContract.tenant.phone}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5 text-slate-400" />
                    {activeContract.tenant.id_type === "passport"
                      ? "Passport"
                      : "National ID"}
                    : {activeContract.tenant.id_number}
                  </span>
                  <Link
                    href="/tenants"
                    className="font-semibold text-slate-900 underline underline-offset-4 hover:text-slate-700"
                  >
                    View ID Vault
                  </Link>
                </div>
              </div>

              {/* Lease metadata */}
            </div>

            {/* Key Lease Stats Grid */}
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-5">
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  Start Date
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {formatShortDate(activeContract.start_date)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  End Date
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {formatShortDate(activeContract.end_date)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  Monthly Due Day
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {formatOrdinal(activeContract.monthly_due_day)} of month
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  Monthly Rent
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(activeContract.monthly_rent)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  Security Deposit
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(activeContract.deposit_amount)}
                </p>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <DoorOpen className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-lg font-bold text-slate-900">
            Room {room.room_number} is Vacant
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Assign an existing tenant to start a new 6- or 12-month contract.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setShowAssignModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
            >
              <UserPlus className="h-4 w-4" />
              Assign Tenant & Start Lease
            </button>
            <Link
              href="/tenants"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Manage Tenants
            </Link>
          </div>
        </section>
      )}

      {/* Monthly Invoice History & Ledger */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Monthly Invoice Ledger
            </h2>
            <p className="text-xs text-slate-500">
              Click any month to expand partial payment history, or adjust extra
              utility fees.
            </p>
          </div>

          {activeContract && (
            <button
              type="button"
              onClick={openCreateInvoiceModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Create Invoice
            </button>
          )}
        </div>

        {invoices.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            No invoices recorded for this room yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {invoices.map((inv) => {
              const isExpanded = Boolean(expandedIds[inv.invoice_id]);
              return (
                <div key={inv.invoice_id} className="bg-white">
                  {/* Invoice Summary Row */}
                  <div className="flex flex-col gap-3 px-5 py-4 transition hover:bg-slate-50/70 lg:flex-row lg:items-center lg:justify-between">
                    <button
                      type="button"
                      onClick={() => toggleExpand(inv.invoice_id)}
                      className="flex flex-1 items-start gap-3 text-left"
                    >
                      <span className="mt-0.5 text-slate-400">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {formatBillingMonth(inv.billing_month)}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize ${
                              STATUS_BADGE[inv.payment_status]
                            }`}
                          >
                            {inv.payment_status}
                          </span>
                          <span className="text-xs text-slate-500">
                            ({inv.payments.length}{" "}
                            {inv.payments.length === 1
                              ? "payment"
                              : "payments"}
                            )
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-500 tabular-nums">
                          Due {formatShortDate(inv.due_date)} · Rent{" "}
                          {formatCurrency(inv.rent_amount)}
                          {inv.extra_fees > 0
                            ? ` + Utilities/Fees ${formatCurrency(inv.extra_fees)}`
                            : ""}
                        </p>
                      </div>
                    </button>

                    {/* Totals + Buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-4 pl-7 lg:pl-0">
                      <div className="flex items-center gap-5 text-right tabular-nums">
                        <div>
                          <p className="text-[11px] text-slate-500">Total Due</p>
                          <p className="text-sm font-bold text-slate-900">
                            {formatCurrency(inv.total_due)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">Paid</p>
                          <p className="text-sm font-bold text-emerald-700">
                            {formatCurrency(inv.total_paid)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-500">Balance</p>
                          <p
                            className={`text-sm font-bold ${
                              inv.balance_due > 0
                                ? "text-red-600"
                                : "text-slate-500"
                            }`}
                          >
                            {formatCurrency(inv.balance_due)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setDrawerTarget({
                              roomId: room.id,
                              roomNumber: room.room_number,
                              tenantName:
                                activeContract?.tenant.full_name ?? "Tenant",
                              invoice: inv,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Log Payment
                        </button>
                        <RowActionMenu
                          label={`Actions for ${formatBillingMonth(
                            inv.billing_month
                          )}`}
                          items={[
                            {
                              label: "Edit Invoice",
                              icon: (
                                <Edit3 className="h-3.5 w-3.5 text-slate-400" />
                              ),
                              onClick: () => openEditInvoiceModal(inv),
                            },
                          ]}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Expanded Partial Payments List */}
                  {isExpanded && (
                    <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:pl-12">
                      {inv.payments.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          No payments recorded against this invoice yet.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                <th className="pb-2 pr-4">Date</th>
                                <th className="pb-2 pr-4">Amount</th>
                                <th className="pb-2 pr-4">Method</th>
                                <th className="pb-2 pr-4">Notes</th>
                                <th className="pb-2 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/70">
                              {inv.payments.map((p) => {
                                const isEditing = editingPaymentId === p.id;
                                const isBusy = paymentSavingId === p.id;

                                if (isEditing) {
                                  return (
                                    <tr key={p.id} className="bg-amber-50/50">
                                      <td className="py-2.5 pr-2">
                                        <input
                                          type="date"
                                          value={editPayDate}
                                          onChange={(e) =>
                                            setEditPayDate(e.target.value)
                                          }
                                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                                        />
                                      </td>
                                      <td className="py-2.5 pr-2">
                                        <input
                                          type="number"
                                          step="0.01"
                                          min="0.01"
                                          value={editPayAmount}
                                          onChange={(e) =>
                                            setEditPayAmount(e.target.value)
                                          }
                                          className="w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold tabular-nums text-slate-900"
                                        />
                                      </td>
                                      <td className="py-2.5 pr-2">
                                        <select
                                          value={editPayMethod}
                                          onChange={(e) =>
                                            setEditPayMethod(
                                              e.target.value as PaymentMethod
                                            )
                                          }
                                          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                                        >
                                          <option value="bank_transfer">
                                            Bank Transfer
                                          </option>
                                          <option value="cash">Cash</option>
                                          <option value="other">Other</option>
                                        </select>
                                      </td>
                                      <td className="py-2.5 pr-2">
                                        <input
                                          type="text"
                                          value={editPayNotes}
                                          onChange={(e) =>
                                            setEditPayNotes(e.target.value)
                                          }
                                          placeholder="Optional notes"
                                          className="w-full min-w-[140px] rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                                        />
                                      </td>
                                      <td className="py-2.5 text-right whitespace-nowrap">
                                        <div className="inline-flex items-center gap-1">
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() =>
                                              handleSaveEditPayment(p.id)
                                            }
                                            className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                                          >
                                            <Check className="h-3 w-3" />
                                            Save
                                          </button>
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() =>
                                              setEditingPaymentId(null)
                                            }
                                            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                                          >
                                            Cancel
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                }

                                return (
                                  <tr key={p.id}>
                                    <td className="py-3.5 pr-4 font-medium text-slate-700 whitespace-nowrap">
                                      {formatShortDate(p.payment_date)}
                                    </td>
                                    <td className="py-3.5 pr-4 font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                                      +{formatCurrency(p.amount_paid)}
                                    </td>
                                    <td className="py-3.5 pr-4 whitespace-nowrap">
                                      <span className="inline-flex rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                        {METHOD_LABELS[p.method]}
                                      </span>
                                    </td>
                                    <td className="py-3.5 pr-4 text-slate-500">
                                      {p.notes || "—"}
                                    </td>
                                    <td className="py-3.5 text-right whitespace-nowrap">
                                      <RowActionMenu
                                        label="Payment actions"
                                        items={[
                                          {
                                            label: "Edit Payment",
                                            icon: (
                                              <Edit3 className="h-3.5 w-3.5 text-slate-400" />
                                            ),
                                            disabled: isBusy,
                                            onClick: () => startEditPayment(p),
                                          },
                                          {
                                            label: "Delete Payment",
                                            icon: (
                                              <Trash2 className="h-3.5 w-3.5" />
                                            ),
                                            tone: "danger",
                                            disabled: isBusy,
                                            onClick: () =>
                                              handleDeletePayment(p.id),
                                          },
                                        ]}
                                      />
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Past Contracts History */}
      {pastContracts.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-bold text-slate-900">
              Previous Contracts ({pastContracts.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-100">
            {pastContracts.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs text-slate-600"
              >
                <div>
                  <span className="font-semibold text-slate-900">
                    {c.tenant.full_name}
                  </span>{" "}
                  · {c.duration_months}-month term ({formatShortDate(c.start_date)}{" "}
                  → {formatShortDate(c.end_date)})
                </div>
                <span className="font-medium tabular-nums">
                  {formatCurrency(c.monthly_rent)}/mo · Closed
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quick + Log Payment Drawer */}
      <LogPaymentDrawer
        target={drawerTarget}
        onClose={() => setDrawerTarget(null)}
        onSuccess={({ amountPaid }) => {
          notify(`Recorded payment of ${formatCurrency(amountPaid)}.`);
          router.refresh();
        }}
      />

      {/* Renew Contract Modal */}
      {showRenewModal && activeContract && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Renew Contract — Room {room.room_number}
                </h3>
                <p className="text-xs text-slate-500">
                  Closes the previous contract and starts a new active lease for{" "}
                  {activeContract.tenant.full_name}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRenewModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRenewSubmit} className="space-y-4 px-6 py-5">
              {actionError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{actionError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Lease Term
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                  {([6, 12] as const).map((months) => (
                    <button
                      key={months}
                      type="button"
                      onClick={() => setRenewDuration(months)}
                      className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                        renewDuration === months
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {months} Months
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    New Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={renewStartDate}
                    onChange={(e) => setRenewStartDate(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Auto-Calculated End Date
                  </label>
                  <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
                    <Calendar className="h-4 w-4 text-slate-400" />
                    {formatShortDate(
                      calculateEndDateIso(renewStartDate, renewDuration)
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Monthly Rent ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={renewRent}
                    onChange={(e) => setRenewRent(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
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
                    value={renewDueDay}
                    onChange={(e) => setRenewDueDay(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Deposit ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={renewDeposit}
                    onChange={(e) => setRenewDeposit(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRenewModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {submitting ? "Renewing..." : "Confirm Renewal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Move Out Confirmation Modal */}
      {showMoveOutModal && activeContract && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <DoorOpen className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Confirm Move Out — Room {room.room_number}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  This will close{" "}
                  <span className="font-semibold text-slate-900">
                    {activeContract.tenant.full_name}
                  </span>
                  &apos;s active contract and set Room {room.room_number} to{" "}
                  <span className="font-semibold">Vacant</span>. All historical
                  invoices and payments will remain preserved.
                </p>
              </div>
            </div>

            {actionError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {actionError}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowMoveOutModal(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleMoveOutConfirm}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {submitting ? "Updating..." : "Confirm Move Out"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Tenant Modal (Vacant Room) */}
      {showAssignModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Assign Tenant — Room {room.room_number}
                </h3>
                <p className="text-xs text-slate-500">
                  Create a new active contract and mark this room occupied.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="space-y-4 px-6 py-5">
              {actionError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {actionError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Tenant
                </label>
                <select
                  required
                  value={assignTenantId}
                  onChange={(e) => setAssignTenantId(e.target.value)}
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  {allTenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name} ({t.id_number})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Lease Term
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-2.5">
                  {([6, 12] as const).map((months) => (
                    <button
                      key={months}
                      type="button"
                      onClick={() => setAssignDuration(months)}
                      className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                        assignDuration === months
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {months} Months
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={assignStartDate}
                    onChange={(e) => setAssignStartDate(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    End Date (Auto)
                  </label>
                  <div className="mt-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
                    {formatShortDate(
                      calculateEndDateIso(assignStartDate, assignDuration)
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Monthly Rent ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={assignRent}
                    onChange={(e) => setAssignRent(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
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
                    value={assignDueDay}
                    onChange={(e) => setAssignDueDay(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Deposit ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={assignDeposit}
                    onChange={(e) => setAssignDeposit(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {submitting ? "Creating..." : "Start Contract"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Invoice Modal */}
      {invoiceModalState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900">
                {invoiceModalState.mode === "edit"
                  ? "Edit Monthly Invoice"
                  : "Create Monthly Invoice"}
              </h3>
              <button
                type="button"
                onClick={() => setInvoiceModalState(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleInvoiceSubmit} className="space-y-4 px-6 py-5">
              {actionError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {actionError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Billing Month
                  </label>
                  <input
                    type="month"
                    required
                    value={invBillingMonth}
                    onChange={(e) => handleBillingMonthChange(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Due Date
                  </label>
                  <input
                    type="date"
                    required
                    value={invDueDate}
                    onChange={(e) => setInvDueDate(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Rent Amount ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={invRentAmount}
                    onChange={(e) => setInvRentAmount(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Extra Fees / Utilities ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={invExtraFees}
                    onChange={(e) => setInvExtraFees(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
                <span className="font-medium text-slate-600">
                  Computed Total Due
                </span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatCurrency(
                    (Number(invRentAmount) || 0) + (Number(invExtraFees) || 0)
                  )}
                </span>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setInvoiceModalState(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {submitting
                    ? "Saving..."
                    : invoiceModalState.mode === "edit"
                      ? "Save Changes"
                      : "Create Invoice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
