"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  DollarSign,
  DoorOpen,
  Download,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import {
  createRoomAction,
  initializeStarterRoomsAction,
  markInvoicePaidAction,
} from "@/app/actions";
import { EditRoomModal } from "@/components/EditRoomModal";
import {
  LogPaymentDrawer,
  type LogPaymentTarget,
} from "@/components/LogPaymentDrawer";
import { RoomLedgerModal } from "@/components/RoomLedgerModal";
import {
  computeDashboardKPIs,
  formatCurrency,
  formatOrdinal,
  getTodayIso,
  resolveRoomUrgency,
} from "@/lib/billing";
import { DEFAULT_WORKSPACE_NAME } from "@/lib/branding";
import {
  buildRoomsCsv,
  getReportCsvFilename,
  getRoomStatusLabel,
} from "@/lib/csv";
import type {
  DashboardData,
  DashboardRoomCard,
  InvoiceWithPayments,
  Payment,
  PaymentMethod,
  RoomStatus,
} from "@/types/database";

type FilterKey = "all" | "overdue" | "partial" | "expiring_holdover" | "vacant";

interface DashboardClientProps {
  initialData: DashboardData;
  workspaceName?: string;
  view?: "dashboard" | "rooms";
}

const URGENCY_STYLES = {
  red: {
    card: "border-red-300 bg-white ring-1 ring-red-100 hover:border-red-400",
    bar: "bg-red-500",
    badge: "bg-red-50 text-red-700 border-red-200",
    balanceText: "text-red-700",
  },
  amber: {
    card: "border-amber-300 bg-white ring-1 ring-amber-100 hover:border-amber-400",
    bar: "bg-amber-500",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    balanceText: "text-amber-700",
  },
  green: {
    card: "border-emerald-200 bg-white hover:border-emerald-300",
    bar: "bg-emerald-500",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    balanceText: "text-emerald-700",
  },
  gray: {
    card: "border-slate-200 bg-slate-50/70 hover:border-slate-300",
    bar: "bg-slate-400",
    badge: "bg-slate-100 text-slate-600 border-slate-200",
    balanceText: "text-slate-500",
  },
} as const;

function recalculateRoomCard(
  card: DashboardRoomCard,
  updatedInvoices: InvoiceWithPayments[],
  todayIso: string
): DashboardRoomCard {
  const normalizedInvoices: InvoiceWithPayments[] = updatedInvoices.map(
    (inv) => {
      const totalPaid =
        Math.round(
          inv.payments.reduce((sum, p) => sum + Number(p.amount_paid), 0) * 100
        ) / 100;
      const balanceDue = Math.max(
        0,
        Math.round((Number(inv.total_due) - totalPaid) * 100) / 100
      );
      const paymentStatus: InvoiceWithPayments["payment_status"] =
        totalPaid >= Number(inv.total_due)
          ? "paid"
          : inv.due_date < todayIso
            ? "overdue"
            : totalPaid > 0
              ? "partial"
              : "unpaid";

      return {
        ...inv,
        total_paid: totalPaid,
        balance_due: balanceDue,
        payment_status: paymentStatus,
      };
    }
  );

  const resolved = resolveRoomUrgency({
    room: card.room,
    contract: card.contract,
    invoices: normalizedInvoices,
    todayIso,
    statusOverride: card.statusOverride,
  });

  return {
    ...card,
    invoices: normalizedInvoices,
    ...resolved,
  };
}

export function DashboardClient({
  initialData,
  workspaceName = DEFAULT_WORKSPACE_NAME,
  view = "dashboard",
}: DashboardClientProps) {
  const router = useRouter();
  const [isRefreshing, startRefreshTransition] = useTransition();
  const [rooms, setRooms] = useState<DashboardRoomCard[]>(initialData.rooms);
  const [kpis, setKpis] = useState(initialData.kpis);
  const [displayWorkspaceName, setDisplayWorkspaceName] =
    useState(workspaceName);
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [drawerTarget, setDrawerTarget] = useState<LogPaymentTarget | null>(
    null
  );
  const [editingRoomId, setEditingRoomId] = useState<number | null>(null);
  const [ledgerRoomId, setLedgerRoomId] = useState<number | null>(null);
  const [markingPaidRoomId, setMarkingPaidRoomId] = useState<number | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);

  // Empty-state onboarding modal & starter rooms state
  const [showFirstRoomModal, setShowFirstRoomModal] = useState(false);
  const [firstRoomNumber, setFirstRoomNumber] = useState("101");
  const [firstRoomRent, setFirstRoomRent] = useState("500");
  const [firstRoomStatus, setFirstRoomStatus] = useState<RoomStatus>("vacant");
  const [onboardingBusy, setOnboardingBusy] = useState<
    "first" | "starter" | null
  >(null);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  useEffect(() => {
    setRooms(initialData.rooms);
    setKpis(initialData.kpis);
  }, [initialData]);

  useEffect(() => {
    setDisplayWorkspaceName(workspaceName);
  }, [workspaceName]);

  useEffect(() => {
    function handleWorkspaceRenamed(ev: Event) {
      const custom = ev as CustomEvent<string>;
      if (typeof custom.detail === "string" && custom.detail.trim()) {
        setDisplayWorkspaceName(custom.detail.trim());
      }
    }
    window.addEventListener("workspace-name-updated", handleWorkspaceRenamed);
    return () =>
      window.removeEventListener(
        "workspace-name-updated",
        handleWorkspaceRenamed
      );
  }, []);

  const editingRoomCard = useMemo(
    () => rooms.find((r) => r.room.id === editingRoomId) ?? null,
    [rooms, editingRoomId]
  );

  const ledgerRoomCard = useMemo(
    () => rooms.find((r) => r.room.id === ledgerRoomId) ?? null,
    [rooms, ledgerRoomId]
  );

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 4000);
  }

  function refreshDashboard() {
    startRefreshTransition(() => {
      router.refresh();
    });
  }

  function handleExportCsv() {
    if (filteredRooms.length === 0) {
      showToast("No visible rooms to export.");
      return;
    }

    const csvContent = buildRoomsCsv(filteredRooms);
    const filename = getReportCsvFilename();
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(
      `Exported ${filteredRooms.length} ${
        filteredRooms.length === 1 ? "room" : "rooms"
      } to ${filename}`
    );
  }

  function applyInvoicesMutation(
    roomId: number,
    mutator: (invoices: InvoiceWithPayments[]) => InvoiceWithPayments[]
  ) {
    const todayIso = getTodayIso();
    setRooms((prev) => {
      const next = prev.map((card) => {
        if (card.room.id !== roomId) return card;
        return recalculateRoomCard(card, mutator(card.invoices), todayIso);
      });
      setKpis(computeDashboardKPIs(next, todayIso));
      return next;
    });
  }

  const counts = useMemo(() => {
    return {
      all: rooms.length,
      overdue: rooms.filter((r) => r.isOverdue).length,
      partial: rooms.filter((r) => r.hasPartialPayment).length,
      expiring_holdover: rooms.filter(
        (r) =>
          r.contractStatus === "expiring" || r.contractStatus === "holdover"
      ).length,
      vacant: rooms.filter(
        (r) => r.room.status === "vacant" || !r.contract
      ).length,
    };
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    switch (activeFilter) {
      case "overdue":
        return rooms.filter((r) => r.isOverdue);
      case "partial":
        return rooms.filter((r) => r.hasPartialPayment);
      case "expiring_holdover":
        return rooms.filter(
          (r) =>
            r.contractStatus === "expiring" || r.contractStatus === "holdover"
        );
      case "vacant":
        return rooms.filter((r) => r.room.status === "vacant" || !r.contract);
      default:
        return rooms;
    }
  }, [rooms, activeFilter]);

  function handlePaymentLogged(payload: {
    invoiceId: string;
    roomId: number;
    amountPaid: number;
    paymentDate: string;
    method: PaymentMethod;
    notes: string | null;
    paymentId: string;
  }) {
    const newPayment: Payment = {
      id: payload.paymentId,
      invoice_id: payload.invoiceId,
      payment_date: payload.paymentDate,
      amount_paid: payload.amountPaid,
      method: payload.method,
      notes: payload.notes,
      created_at: new Date().toISOString(),
    };

    applyInvoicesMutation(payload.roomId, (invoices) =>
      invoices.map((inv) =>
        inv.invoice_id === payload.invoiceId
          ? {
              ...inv,
              payments: [newPayment, ...inv.payments].sort((a, b) =>
                b.payment_date.localeCompare(a.payment_date)
              ),
            }
          : inv
      )
    );

    const roomNum =
      rooms.find((r) => r.room.id === payload.roomId)?.room.room_number ?? "";
    showToast(
      `Recorded ${formatCurrency(payload.amountPaid)} for Room ${roomNum}`
    );
    router.refresh();
  }

  function handlePaymentUpdated(payload: {
    roomId: number;
    invoiceId: string;
    payment: Payment;
  }) {
    applyInvoicesMutation(payload.roomId, (invoices) =>
      invoices.map((inv) =>
        inv.invoice_id === payload.invoiceId
          ? {
              ...inv,
              payments: inv.payments
                .map((p) =>
                  p.id === payload.payment.id ? payload.payment : p
                )
                .sort((a, b) => b.payment_date.localeCompare(a.payment_date)),
            }
          : inv
      )
    );
    showToast("Payment updated and balances recalculated.");
    router.refresh();
  }

  function handlePaymentDeleted(payload: {
    roomId: number;
    invoiceId: string;
    paymentId: string;
  }) {
    applyInvoicesMutation(payload.roomId, (invoices) =>
      invoices.map((inv) =>
        inv.invoice_id === payload.invoiceId
          ? {
              ...inv,
              payments: inv.payments.filter((p) => p.id !== payload.paymentId),
            }
          : inv
      )
    );
    showToast("Payment deleted and balances recalculated.");
    router.refresh();
  }

  function applyMarkedPaidLocally(payload: {
    roomId: number;
    roomNumber: string;
    invoiceId: string;
    paymentId: string;
    amountPaid: number;
    paymentDate: string;
    method: PaymentMethod;
    notes: string;
  }) {
    const newPayment: Payment = {
      id: payload.paymentId,
      invoice_id: payload.invoiceId,
      payment_date: payload.paymentDate,
      amount_paid: payload.amountPaid,
      method: payload.method,
      notes: payload.notes,
      created_at: new Date().toISOString(),
    };

    applyInvoicesMutation(payload.roomId, (invoices) =>
      invoices.map((inv) =>
        inv.invoice_id === payload.invoiceId
          ? {
              ...inv,
              payments: [newPayment, ...inv.payments].sort((a, b) =>
                b.payment_date.localeCompare(a.payment_date)
              ),
            }
          : inv
      )
    );

    showToast(
      `Room ${payload.roomNumber} marked as fully paid (${formatCurrency(
        payload.amountPaid
      )} settled).`
    );
    router.refresh();
  }

  async function handleCardQuickMarkPaid(card: DashboardRoomCard) {
    if (!card.currentInvoice || card.currentInvoice.balance_due <= 0) return;
    setMarkingPaidRoomId(card.room.id);
    const res = await markInvoicePaidAction({
      invoiceId: card.currentInvoice.invoice_id,
      roomId: card.room.id,
    });
    setMarkingPaidRoomId(null);

    if (!res.ok || !res.data) {
      showToast(res.error ?? "Unable to mark room as paid.");
      return;
    }

    applyMarkedPaidLocally({
      roomId: card.room.id,
      roomNumber: card.room.room_number,
      invoiceId: card.currentInvoice.invoice_id,
      ...res.data,
    });
  }

  const filterPills: Array<{ key: FilterKey; label: string; count: number }> = [
    { key: "all", label: "All", count: counts.all },
    { key: "overdue", label: "Overdue", count: counts.overdue },
    { key: "partial", label: "Partial", count: counts.partial },
    {
      key: "expiring_holdover",
      label: "Expiring / Holdover",
      count: counts.expiring_holdover,
    },
    { key: "vacant", label: "Vacant", count: counts.vacant },
  ];

  const collectionRate =
    kpis.expectedThisMonth > 0
      ? Math.round((kpis.collectedThisMonth / kpis.expectedThisMonth) * 100)
      : 0;

  async function handleInitializeStarterRooms() {
    setOnboardingError(null);
    setOnboardingBusy("starter");
    const res = await initializeStarterRoomsAction(14);
    setOnboardingBusy(null);

    if (!res.ok) {
      setOnboardingError(res.error ?? "Unable to initialize starter rooms.");
      return;
    }

    showToast("Initialized 14 starter rooms (101–114).");
    router.refresh();
  }

  async function handleCreateFirstRoom(e: React.FormEvent) {
    e.preventDefault();
    setOnboardingError(null);
    setOnboardingBusy("first");

    const res = await createRoomAction({
      roomNumber: firstRoomNumber,
      baseRent: Number(firstRoomRent),
      status: firstRoomStatus,
    });
    setOnboardingBusy(null);

    if (!res.ok) {
      setOnboardingError(res.error ?? "Unable to create room.");
      return;
    }

    const num = firstRoomNumber.trim();
    setShowFirstRoomModal(false);
    showToast(`Created Room ${num}.`);
    router.refresh();
  }

  // Brand-new user empty onboarding state (0 rooms)
  if (rooms.length === 0) {
    return (
      <div className="mx-auto max-w-2xl py-8 sm:py-14">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-10">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm">
            <Building2 className="h-7 w-7" />
          </div>

          <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">
            Welcome to {displayWorkspaceName}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
            Your workspace is private and ready. Add your first room manually or
            initialize a ready-to-use set of 14 starter rooms (101–114) in one
            click.
          </p>

          {onboardingError && (
            <div className="mx-auto mt-5 flex max-w-md items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-left text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{onboardingError}</span>
            </div>
          )}

          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              disabled={onboardingBusy !== null}
              onClick={() => {
                setOnboardingError(null);
                setFirstRoomNumber("101");
                setFirstRoomRent("500");
                setFirstRoomStatus("vacant");
                setShowFirstRoomModal(true);
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60 sm:w-auto"
            >
              <Plus className="h-4 w-4" />
              Create First Room
            </button>

            <button
              type="button"
              disabled={onboardingBusy !== null}
              onClick={handleInitializeStarterRooms}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:opacity-60 sm:w-auto"
            >
              <Sparkles className="h-4 w-4 text-amber-500" />
              {onboardingBusy === "starter"
                ? "Creating Rooms 101–114..."
                : "Initialize Starter Rooms (101–114)"}
            </button>
          </div>

          <p className="mt-6 text-xs text-slate-400">
            All rooms, tenants, leases, and payments you create are strictly
            isolated to your account via Supabase RLS.
          </p>
        </div>

        {/* Create First Room Modal */}
        {showFirstRoomModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            aria-label="Create First Room"
          >
            <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                <h2 className="text-base font-bold text-slate-900">
                  Create Your First Room
                </h2>
                <button
                  type="button"
                  onClick={() => setShowFirstRoomModal(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form
                onSubmit={handleCreateFirstRoom}
                className="space-y-4 px-6 py-5"
              >
                {onboardingError && (
                  <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    <span>{onboardingError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Room Number
                  </label>
                  <input
                    type="text"
                    required
                    value={firstRoomNumber}
                    onChange={(e) => setFirstRoomNumber(e.target.value)}
                    placeholder="e.g. 101"
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Base Monthly Rent ($)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      value={firstRoomRent}
                      onChange={(e) => setFirstRoomRent(e.target.value)}
                      className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Initial Status
                    </label>
                    <select
                      value={firstRoomStatus}
                      onChange={(e) =>
                        setFirstRoomStatus(e.target.value as RoomStatus)
                      }
                      className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                    >
                      <option value="vacant">Vacant</option>
                      <option value="occupied">Occupied</option>
                      <option value="maintenance">Maintenance</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowFirstRoomModal(false)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={onboardingBusy === "first"}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {onboardingBusy === "first" ? "Creating..." : "Create Room"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Page Title Row */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {view === "rooms"
              ? `Rooms (${rooms.length})`
              : `${displayWorkspaceName} (${rooms.length} ${
                  rooms.length === 1 ? "Room" : "Rooms"
                })`}
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            {view === "rooms"
              ? "Filter units by payment or lease urgency, log installments, edit contracts, and export CSV reports."
              : "Track staggered rent due dates, partial installments, and edit any room, lease, or payment directly."}
          </p>
        </div>

        {toast && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-sm">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {toast}
          </div>
        )}
      </div>

      {/* Top KPI Bar (shown on main Dashboard overview) */}
      {view === "dashboard" && (
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Expected This Month
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatCurrency(kpis.expectedThisMonth)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {rooms.length - counts.vacant} occupied of {rooms.length} rooms
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Collected
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-bold text-emerald-700 tabular-nums">
            {formatCurrency(kpis.collectedThisMonth)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {collectionRate}% of monthly expected rent
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Overdue
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-2.5 text-2xl font-bold tabular-nums ${
              kpis.totalOverdue > 0 ? "text-red-600" : "text-slate-900"
            }`}
          >
            {formatCurrency(kpis.totalOverdue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {counts.overdue} {counts.overdue === 1 ? "room" : "rooms"} past due
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Contracts Needing Action
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <CalendarClock className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-2.5 text-2xl font-bold tabular-nums ${
              kpis.contractsNeedingAction > 0
                ? "text-amber-700"
                : "text-slate-900"
            }`}
          >
            {kpis.contractsNeedingAction}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Expiring ≤30 days or Holdover
          </p>
        </div>
      </section>
      )}

      {/* Filter Pills + Export CSV Toolbar */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {filterPills.map((pill) => {
            const isSelected = activeFilter === pill.key;
            return (
              <button
                key={pill.key}
                type="button"
                onClick={() => setActiveFilter(pill.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition sm:px-3.5 ${
                  isSelected
                    ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                    isSelected
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          {isRefreshing && (
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Syncing...
            </span>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRooms.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </section>

      {/* Room Cards Grid */}
      {filteredRooms.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-700">
            No rooms match this filter right now.
          </p>
          <button
            type="button"
            onClick={() => setActiveFilter("all")}
            className="mt-3 text-xs font-semibold text-slate-900 underline underline-offset-4"
          >
            Show all {rooms.length} rooms
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredRooms.map((card) => {
            const style = URGENCY_STYLES[card.urgency];
            const isOccupied = Boolean(card.contract && card.tenant);

            return (
              <div
                key={card.room.id}
                className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border shadow-sm transition ${style.card}`}
              >
                {/* Top urgency color stripe */}
                <div className={`h-1.5 w-full ${style.bar}`} />

                <div className="flex flex-1 flex-col p-4">
                  {/* Card Top Row: Room # + Edit Pencil + Status Pill */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/rooms/${card.room.id}`}
                        className="group inline-flex items-center gap-1 text-lg font-bold tracking-tight text-slate-900 hover:text-slate-700"
                      >
                        Room {card.room.room_number}
                        <ArrowUpRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-700" />
                      </Link>
                      <p className="mt-0.5 truncate text-sm font-medium text-slate-700">
                        {isOccupied ? card.tenant!.full_name : "Vacant Room"}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingRoomId(card.room.id)}
                        title={`Edit Room ${card.room.room_number} & Lease`}
                        aria-label={`Edit Room ${card.room.room_number}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style.badge}`}
                        title={
                          card.statusOverride !== "auto"
                            ? `Manual override: Force ${card.statusOverride}`
                            : undefined
                        }
                      >
                        {card.statusOverride !== "auto" && (
                          <Lock className="h-2.5 w-2.5" />
                        )}
                        {getRoomStatusLabel(card)}
                      </span>
                    </div>
                  </div>

                  {/* Middle Meta: Due Day & Balance */}
                  {isOccupied && card.contract ? (
                    <div className="mt-4 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Clock className="h-3.5 w-3.5" />
                          Due: {formatOrdinal(card.contract.monthly_due_day)}
                        </span>
                        <span className="font-medium text-slate-600 tabular-nums">
                          {formatCurrency(card.contract.monthly_rent)}/mo
                        </span>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2.5">
                        <div className="flex items-baseline justify-between">
                          <span className="text-[11px] font-medium text-slate-500">
                            Remaining Balance
                          </span>
                          <span
                            className={`text-base font-bold tabular-nums ${style.balanceText}`}
                          >
                            {formatCurrency(card.remainingBalance)}
                          </span>
                        </div>
                        {card.currentInvoice &&
                          card.currentInvoice.total_paid > 0 &&
                          card.currentInvoice.balance_due > 0 && (
                            <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                              Paid {formatCurrency(card.currentInvoice.total_paid)}{" "}
                              of {formatCurrency(card.currentInvoice.total_due)}
                            </p>
                          )}
                      </div>

                      {/* Contract Health Badge */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {card.contractStatus === "holdover" ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                            <AlertTriangle className="h-3 w-3" />
                            Expired - Holdover ({card.contractDaysDelta}d)
                          </span>
                        ) : card.contractStatus === "expiring" ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            <CalendarClock className="h-3 w-3" />
                            Expiring in {card.contractDaysDelta}d
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {card.contract.duration_months}mo lease ·{" "}
                            {card.contractDaysDelta}d left
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 flex flex-1 flex-col justify-center rounded-xl border border-dashed border-slate-300 bg-white/70 px-3 py-5 text-center">
                      <DoorOpen className="mx-auto h-5 w-5 text-slate-400" />
                      <p className="mt-1.5 text-xs font-medium text-slate-600">
                        Base rent {formatCurrency(card.room.base_rent)}/mo
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        Ready for new tenant
                      </p>
                    </div>
                  )}
                </div>

                {/* Card Footer Action Row */}
                <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 bg-slate-50/50 px-3.5 py-3">
                  {isOccupied && card.currentInvoice ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setDrawerTarget({
                            roomId: card.room.id,
                            roomNumber: card.room.room_number,
                            tenantName: card.tenant!.full_name,
                            invoice: card.currentInvoice!,
                          })
                        }
                        className={`inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold shadow-sm transition whitespace-nowrap ${
                          card.remainingBalance > 0
                            ? "bg-slate-900 text-white hover:bg-slate-800"
                            : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Log Payment
                      </button>

                      {card.currentInvoice.balance_due > 0 &&
                        (card.isOverdue || card.hasPartialPayment) && (
                          <button
                            type="button"
                            disabled={markingPaidRoomId === card.room.id}
                            onClick={() => handleCardQuickMarkPaid(card)}
                            title={`Mark Room ${card.room.room_number} as fully paid (${formatCurrency(
                              card.currentInvoice.balance_due
                            )})`}
                            className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {markingPaidRoomId === card.room.id
                              ? "..."
                              : "Mark Paid"}
                          </button>
                        )}
                    </>
                  ) : isOccupied ? (
                    <Link
                      href={`/rooms/${card.room.id}`}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      Create Invoice
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingRoomId(card.room.id)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      Assign / Edit
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setLedgerRoomId(card.room.id)}
                    className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    Ledger
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Quick + Log Payment Slide-Over Drawer */}
      <LogPaymentDrawer
        target={drawerTarget}
        onClose={() => setDrawerTarget(null)}
        onSuccess={handlePaymentLogged}
      />

      {/* Edit Room & Lease Modal */}
      <EditRoomModal
        card={editingRoomCard}
        onClose={() => setEditingRoomId(null)}
        onSaved={(roomNum) => {
          showToast(`Updated Room ${roomNum} & lease details.`);
          refreshDashboard();
        }}
        onMarkedPaid={applyMarkedPaidLocally}
      />

      {/* Quick Ledger Modal with Edit & Delete Payments */}
      <RoomLedgerModal
        card={ledgerRoomCard}
        onClose={() => setLedgerRoomId(null)}
        onOpenLogPayment={(inv) => {
          if (!ledgerRoomCard) return;
          setDrawerTarget({
            roomId: ledgerRoomCard.room.id,
            roomNumber: ledgerRoomCard.room.room_number,
            tenantName: ledgerRoomCard.tenant?.full_name ?? "Tenant",
            invoice: inv,
          });
        }}
        onPaymentUpdated={handlePaymentUpdated}
        onPaymentDeleted={handlePaymentDeleted}
      />
    </div>
  );
}
