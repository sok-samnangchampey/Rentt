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
  DoorClosed,
  Download,
  FileText,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Search,
  Sparkles,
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
  RowActionMenu,
  type RowActionItem,
} from "@/components/RowActionMenu";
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

const STATUS_PILL_STYLES = {
  red: {
    pill: "border-red-200/80 bg-red-50 text-red-700",
    dot: "bg-red-500",
    balanceText: "text-red-600",
  },
  amber: {
    pill: "border-amber-200/80 bg-amber-50 text-amber-800",
    dot: "bg-amber-500",
    balanceText: "text-amber-700",
  },
  green: {
    pill: "border-emerald-200/80 bg-emerald-50 text-emerald-700",
    dot: "bg-emerald-500",
    balanceText: "text-slate-900",
  },
  gray: {
    pill: "border-slate-200 bg-slate-100 text-slate-600",
    dot: "bg-slate-400",
    balanceText: "text-slate-400",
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
  const [searchQuery, setSearchQuery] = useState("");
  const [drawerTarget, setDrawerTarget] = useState<LogPaymentTarget | null>(
    null
  );
  const [editingRoomId, setEditingRoomId] = useState<number | null>(null);
  const [ledgerRoomId, setLedgerRoomId] = useState<number | null>(null);
  const [markingPaidRoomId, setMarkingPaidRoomId] = useState<number | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);

  // Add Room modal state (used by both primary header CTA and 0-room onboarding)
  const [showAddRoomModal, setShowAddRoomModal] = useState(false);
  const [newRoomNumber, setNewRoomNumber] = useState("101");
  const [newRoomRent, setNewRoomRent] = useState("500");
  const [newRoomStatus, setNewRoomStatus] = useState<RoomStatus>("vacant");
  const [addRoomBusy, setAddRoomBusy] = useState<"create" | "starter" | null>(
    null
  );
  const [addRoomError, setAddRoomError] = useState<string | null>(null);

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

  function openAddRoomModal(defaultNumber = "") {
    setAddRoomError(null);
    setNewRoomNumber(defaultNumber);
    setNewRoomRent("500");
    setNewRoomStatus("vacant");
    setShowAddRoomModal(true);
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
      vacant: rooms.filter((r) => r.room.status === "vacant" || !r.contract)
        .length,
    };
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    let list: DashboardRoomCard[];
    switch (activeFilter) {
      case "overdue":
        list = rooms.filter((r) => r.isOverdue);
        break;
      case "partial":
        list = rooms.filter((r) => r.hasPartialPayment);
        break;
      case "expiring_holdover":
        list = rooms.filter(
          (r) =>
            r.contractStatus === "expiring" || r.contractStatus === "holdover"
        );
        break;
      case "vacant":
        list = rooms.filter((r) => r.room.status === "vacant" || !r.contract);
        break;
      default:
        list = rooms;
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (r) =>
        r.room.room_number.toLowerCase().includes(q) ||
        (r.tenant?.full_name.toLowerCase().includes(q) ?? false)
    );
  }, [rooms, activeFilter, searchQuery]);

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
    refreshDashboard();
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
    refreshDashboard();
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
    refreshDashboard();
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
    refreshDashboard();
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

  async function handleInitializeStarterRooms() {
    setAddRoomError(null);
    setAddRoomBusy("starter");
    const res = await initializeStarterRoomsAction(14);
    setAddRoomBusy(null);

    if (!res.ok) {
      setAddRoomError(res.error ?? "Unable to initialize starter rooms.");
      return;
    }

    showToast("Initialized 14 starter rooms (101–114).");
    refreshDashboard();
  }

  async function handleCreateRoomSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAddRoomError(null);
    setAddRoomBusy("create");

    const res = await createRoomAction({
      roomNumber: newRoomNumber,
      baseRent: Number(newRoomRent),
      status: newRoomStatus,
    });
    setAddRoomBusy(null);

    if (!res.ok) {
      setAddRoomError(res.error ?? "Unable to create room.");
      return;
    }

    const num = newRoomNumber.trim();
    setShowAddRoomModal(false);
    showToast(`Created Room ${num}.`);
    refreshDashboard();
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

  const addRoomModal = showAddRoomModal && (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Add Room"
    >
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <DoorClosed className="h-4 w-4 text-slate-500" />
            <h2 className="text-base font-bold text-slate-900">Add Room</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowAddRoomModal(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleCreateRoomSubmit} className="space-y-4 px-6 py-5">
          {addRoomError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{addRoomError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Room Number
            </label>
            <input
              type="text"
              required
              autoFocus
              value={newRoomNumber}
              onChange={(e) => setNewRoomNumber(e.target.value)}
              placeholder="e.g. 101 or 115"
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
                value={newRoomRent}
                onChange={(e) => setNewRoomRent(e.target.value)}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Initial Status
              </label>
              <select
                value={newRoomStatus}
                onChange={(e) => setNewRoomStatus(e.target.value as RoomStatus)}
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
              onClick={() => setShowAddRoomModal(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={addRoomBusy === "create"}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {addRoomBusy === "create" ? "Creating..." : "Create Room"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  // Brand-new user empty onboarding state (0 rooms)
  if (rooms.length === 0) {
    return (
      <div className="mx-auto max-w-2xl py-8 sm:py-14">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center sm:p-10">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white">
            <Building2 className="h-6 w-6" />
          </div>

          <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">
            Welcome to {displayWorkspaceName}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
            Your workspace is private and ready. Add your first room manually or
            initialize 14 starter rooms (101–114) in one click.
          </p>

          {addRoomError && (
            <div className="mx-auto mt-5 flex max-w-md items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-left text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{addRoomError}</span>
            </div>
          )}

          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              disabled={addRoomBusy !== null}
              onClick={() => openAddRoomModal("101")}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 sm:w-auto"
            >
              <Plus className="h-4 w-4" />
              Create First Room
            </button>

            <button
              type="button"
              disabled={addRoomBusy !== null}
              onClick={handleInitializeStarterRooms}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 sm:w-auto"
            >
              <Sparkles className="h-4 w-4 text-amber-500" />
              {addRoomBusy === "starter"
                ? "Creating Rooms 101–114..."
                : "Initialize Starter Rooms (101–114)"}
            </button>
          </div>

          <p className="mt-6 text-xs text-slate-400">
            All rooms, tenants, leases, and payments are strictly isolated to
            your account via Supabase RLS.
          </p>
        </div>

        {addRoomModal}
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Clean Page Header: Title + Subtitle Left, Single Primary CTA Right */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {view === "rooms" ? "Rooms" : displayWorkspaceName}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {view === "rooms"
              ? `${rooms.length} total units · ${
                  rooms.length - counts.vacant
                } occupied, ${counts.vacant} vacant.`
              : "Monthly rent collection, staggered due dates, and lease health."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAddRoomModal("")}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Add Room
        </button>
      </div>

      {toast && (
        <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {toast}
        </div>
      )}

      {/* Calmer KPI Summary Cards */}
      {view === "dashboard" && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">
              Expected This Month
            </p>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatCurrency(kpis.expectedThisMonth)}
            </p>
            <p className="mt-1.5 text-xs text-slate-400">
              {rooms.length - counts.vacant} of {rooms.length} rooms occupied
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">
              Total Collected
            </p>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-emerald-700 tabular-nums">
              {formatCurrency(kpis.collectedThisMonth)}
            </p>
            <p className="mt-1.5 text-xs text-slate-400">
              {collectionRate}% of monthly expected rent
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Total Overdue</p>
            <p
              className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${
                kpis.totalOverdue > 0 ? "text-red-600" : "text-slate-900"
              }`}
            >
              {formatCurrency(kpis.totalOverdue)}
            </p>
            <p className="mt-1.5 text-xs text-slate-400">
              {counts.overdue} {counts.overdue === 1 ? "room" : "rooms"} past
              due
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">
              Contracts Needing Action
            </p>
            <p
              className={`mt-2 text-2xl font-semibold tracking-tight tabular-nums ${
                kpis.contractsNeedingAction > 0
                  ? "text-amber-700"
                  : "text-slate-900"
              }`}
            >
              {kpis.contractsNeedingAction}
            </p>
            <p className="mt-1.5 text-xs text-slate-400">
              Expiring ≤30 days or holdover
            </p>
          </div>
        </section>
      )}

      {/* Unified Low-Emphasis Horizontal Toolbar */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search room or tenant..."
              className="block w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {filterPills.map((pill) => {
              const isSelected = activeFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setActiveFilter(pill.key)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    isSelected
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`text-[11px] tabular-nums ${
                      isSelected ? "text-slate-300" : "text-slate-400"
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 self-start lg:self-auto">
          {isRefreshing && (
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Syncing
            </span>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRooms.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </section>

      {/* Cleaner Room Cards Grid */}
      {filteredRooms.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            No rooms match the current filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveFilter("all");
              setSearchQuery("");
            }}
            className="mt-2.5 text-xs font-semibold text-slate-900 underline underline-offset-4"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredRooms.map((card) => {
            const style = STATUS_PILL_STYLES[card.urgency];
            const isOccupied = Boolean(card.contract && card.tenant);
            const canQuickMarkPaid = Boolean(
              isOccupied &&
                card.currentInvoice &&
                card.currentInvoice.balance_due > 0
            );

            const menuItems: RowActionItem[] = [
              ...(canQuickMarkPaid
                ? [
                    {
                      label:
                        markingPaidRoomId === card.room.id
                          ? "Settling..."
                          : `Mark Paid (${formatCurrency(
                              card.currentInvoice!.balance_due
                            )})`,
                      icon: <Check className="h-3.5 w-3.5" />,
                      tone: "success" as const,
                      disabled: markingPaidRoomId === card.room.id,
                      onClick: () => handleCardQuickMarkPaid(card),
                    },
                  ]
                : []),
              {
                label: "Edit Room & Lease",
                icon: <Pencil className="h-3.5 w-3.5 text-slate-400" />,
                onClick: () => setEditingRoomId(card.room.id),
              },
              {
                label: "Quick Ledger",
                icon: <FileText className="h-3.5 w-3.5 text-slate-400" />,
                onClick: () => setLedgerRoomId(card.room.id),
              },
              {
                label: "Full Room Details",
                icon: <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />,
                href: `/rooms/${card.room.id}`,
              },
            ];

            const balanceColorClass =
              card.remainingBalance <= 0
                ? "text-slate-900"
                : card.urgency === "red"
                  ? "text-red-600"
                  : card.urgency === "amber"
                    ? "text-amber-700"
                    : "text-slate-900";

            return (
              <div
                key={card.room.id}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300"
              >
                {/* Top Row: Room # + Tenant Name | Concise Status Pill + Overflow Menu */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/rooms/${card.room.id}`}
                      className="text-base font-semibold tracking-tight text-slate-900 hover:underline underline-offset-4"
                    >
                      Room {card.room.room_number}
                    </Link>
                    <p className="mt-0.5 truncate text-sm text-slate-500">
                      {isOccupied ? card.tenant!.full_name : "Vacant"}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${style.pill}`}
                      title={
                        card.statusOverride !== "auto"
                          ? `Manual override: Force ${card.statusOverride}`
                          : undefined
                      }
                    >
                      {card.statusOverride !== "auto" ? (
                        <Lock className="h-2.5 w-2.5" />
                      ) : (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${style.dot}`}
                        />
                      )}
                      {getRoomStatusLabel(card)}
                    </span>

                    <RowActionMenu
                      label={`Actions for Room ${card.room.room_number}`}
                      items={menuItems}
                    />
                  </div>
                </div>

                {/* High-Signal Financial & Schedule Body (top-aligned across every card in a row) */}
                <div className="mt-5 flex-1">
                  {isOccupied && card.contract ? (
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs text-slate-400">
                          Remaining balance
                        </span>
                        <span
                          className={`text-lg font-semibold tabular-nums ${balanceColorClass}`}
                        >
                          {formatCurrency(card.remainingBalance)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                        <span>
                          {formatCurrency(card.contract.monthly_rent)}/mo
                        </span>
                        <span>
                          Due {formatOrdinal(card.contract.monthly_due_day)}
                        </span>
                      </div>

                      {card.contractStatus === "holdover" && (
                        <p className="inline-flex items-center gap-1.5 pt-1 text-xs font-medium text-red-600">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          Lease expired ({card.contractDaysDelta}d holdover)
                        </p>
                      )}
                      {card.contractStatus === "expiring" && (
                        <p className="inline-flex items-center gap-1.5 pt-1 text-xs font-medium text-amber-700">
                          <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                          Lease expires in {card.contractDaysDelta}d
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="py-2">
                      <p className="text-sm font-medium text-slate-600 tabular-nums">
                        {formatCurrency(card.room.base_rent)}/mo base rent
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Ready for a new lease
                      </p>
                    </div>
                  )}
                </div>

                {/* Calm Single Contextual Footer Action */}
                <div className="mt-5 border-t border-slate-100 pt-3.5">
                  {isOccupied &&
                  card.currentInvoice &&
                  card.remainingBalance > 0 ? (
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
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-slate-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Log Payment
                    </button>
                  ) : isOccupied ? (
                    <Link
                      href={`/rooms/${card.room.id}`}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                    >
                      View Room Ledger
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingRoomId(card.room.id)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      Assign Tenant
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Modals & Drawers */}
      {addRoomModal}

      <LogPaymentDrawer
        target={drawerTarget}
        onClose={() => setDrawerTarget(null)}
        onSuccess={handlePaymentLogged}
      />

      <EditRoomModal
        card={editingRoomCard}
        onClose={() => setEditingRoomId(null)}
        onSaved={(roomNum) => {
          showToast(`Updated Room ${roomNum} & lease details.`);
          refreshDashboard();
        }}
        onMarkedPaid={applyMarkedPaidLocally}
      />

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
