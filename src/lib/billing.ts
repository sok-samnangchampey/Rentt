import type {
  CardUrgency,
  Contract,
  ContractHealthStatus,
  DashboardKPIs,
  DashboardRoomCard,
  InvoiceBalance,
  PaymentStatus,
  Room,
  StatusOverride,
} from "@/types/database";

export interface RawInvoiceRow {
  id: string;
  contract_id: string;
  billing_month: string;
  due_date: string;
  rent_amount: number | string;
  extra_fees: number | string;
  total_due?: number | string | null;
  created_at?: string | null;
}

export interface RawPaymentAmountRow {
  invoice_id: string;
  amount_paid: number | string;
}

/**
 * Computes total_due, total_paid, balance_due (balance remaining), and payment_status
 * directly from raw `invoices` and `payments` table rows.
 */
export function computeInvoiceBalances(
  invoices: RawInvoiceRow[],
  payments: RawPaymentAmountRow[],
  todayIso: string = getTodayIso()
): InvoiceBalance[] {
  const paidByInvoice = new Map<string, number>();
  for (const p of payments) {
    const key = String(p.invoice_id);
    const prev = paidByInvoice.get(key) ?? 0;
    paidByInvoice.set(key, prev + Number(p.amount_paid ?? 0));
  }

  return invoices.map((inv) => {
    const invoiceId = String(inv.id);
    const rentAmount = Number(inv.rent_amount ?? 0);
    const extraFees = Number(inv.extra_fees ?? 0);
    const totalDue =
      inv.total_due !== undefined && inv.total_due !== null
        ? Number(inv.total_due)
        : Math.round((rentAmount + extraFees) * 100) / 100;
    const totalPaid =
      Math.round((paidByInvoice.get(invoiceId) ?? 0) * 100) / 100;
    const balanceRemaining = Math.max(
      0,
      Math.round((totalDue - totalPaid) * 100) / 100
    );
    const dueDate = String(inv.due_date).slice(0, 10);

    let paymentStatus: PaymentStatus = "unpaid";
    if (totalPaid >= totalDue) {
      paymentStatus = "paid";
    } else if (dueDate < todayIso) {
      paymentStatus = "overdue";
    } else if (totalPaid > 0) {
      paymentStatus = "partial";
    }

    return {
      invoice_id: invoiceId,
      contract_id: String(inv.contract_id),
      billing_month: String(inv.billing_month).slice(0, 10),
      due_date: dueDate,
      rent_amount: rentAmount,
      extra_fees: extraFees,
      total_due: totalDue,
      total_paid: totalPaid,
      balance_due: balanceRemaining,
      payment_status: paymentStatus,
      created_at: String(inv.created_at ?? ""),
    };
  });
}

const MS_PER_DAY = 86_400_000;

/** Returns today's date as YYYY-MM-DD in UTC (or local date when requested). */
export function getTodayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Parses YYYY-MM-DD cleanly into a UTC midnight Date without timezone drift. */
export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatIsoDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Difference in whole calendar days: (targetIso - baseIso). Positive means target is in the future. */
export function diffCalendarDays(baseIso: string, targetIso: string): number {
  const base = parseIsoDate(baseIso).getTime();
  const target = parseIsoDate(targetIso).getTime();
  return Math.round((target - base) / MS_PER_DAY);
}

/** Clamps a due day (1–31) to the last valid day of the given year & 0-based month. */
export function getClampedDueDate(
  year: number,
  monthIndex0: number,
  dueDay: number
): Date {
  const lastDayOfMonth = new Date(
    Date.UTC(year, monthIndex0 + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(Math.max(1, Math.trunc(dueDay)), lastDayOfMonth);
  return new Date(Date.UTC(year, monthIndex0, clampedDay));
}

/**
 * Checks whether a contract's next monthly due date falls within [0, windowDays] from todayIso.
 * Checks both the current calendar month and the next calendar month (handles due days 1–5 at month end).
 */
export function getUpcomingInvoiceCandidate(
  todayIso: string,
  monthlyDueDay: number,
  windowDays = 5
): { billingMonth: string; dueDate: string; daysUntilDue: number } | null {
  const today = parseIsoDate(todayIso);
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();

  const monthsToCheck: Array<{ y: number; m: number }> = [
    { y: year, m: month },
    month === 11 ? { y: year + 1, m: 0 } : { y: year, m: month + 1 },
  ];

  for (const { y, m } of monthsToCheck) {
    const dueDateObj = getClampedDueDate(y, m, monthlyDueDay);
    const dueDateIso = formatIsoDateUtc(dueDateObj);
    const daysUntilDue = diffCalendarDays(todayIso, dueDateIso);

    if (daysUntilDue >= 0 && daysUntilDue <= windowDays) {
      const billingMonth = `${y}-${String(m + 1).padStart(2, "0")}-01`;
      return { billingMonth, dueDate: dueDateIso, daysUntilDue };
    }
  }

  return null;
}

/** Computes end_date = start_date + duration_months matching the PostgreSQL trigger logic. */
export function calculateEndDateIso(
  startDateIso: string,
  durationMonths: 6 | 12
): string {
  const start = parseIsoDate(startDateIso);
  const startYear = start.getUTCFullYear();
  const startMonth = start.getUTCMonth();
  const startDay = start.getUTCDate();

  const totalMonths = startMonth + durationMonths;
  const targetYear = startYear + Math.floor(totalMonths / 12);
  const targetMonth = totalMonths % 12;

  return formatIsoDateUtc(getClampedDueDate(targetYear, targetMonth, startDay));
}

export function getContractHealth(
  contract: Pick<Contract, "end_date" | "is_active"> | null,
  todayIso: string = getTodayIso()
): { status: ContractHealthStatus; daysDelta: number } {
  if (!contract || !contract.is_active) {
    return { status: "none", daysDelta: 0 };
  }

  const diff = diffCalendarDays(todayIso, contract.end_date);
  if (diff < 0) {
    return { status: "holdover", daysDelta: Math.abs(diff) };
  }
  if (diff <= 30) {
    return { status: "expiring", daysDelta: diff };
  }
  return { status: "active", daysDelta: diff };
}

export function resolveRoomUrgency(params: {
  room: Room;
  contract: Contract | null;
  invoices: InvoiceBalance[];
  todayIso?: string;
  statusOverride?: StatusOverride;
}): {
  currentInvoice: InvoiceBalance | null;
  openOverdueTotal: number;
  remainingBalance: number;
  hasPartialPayment: boolean;
  isDueSoon: boolean;
  isOverdue: boolean;
  contractStatus: ContractHealthStatus;
  contractDaysDelta: number;
  statusOverride: StatusOverride;
  urgency: CardUrgency;
  urgencyReasons: string[];
} {
  const todayIso = params.todayIso ?? getTodayIso();
  const { room, contract, invoices } = params;
  const statusOverride: StatusOverride = params.statusOverride ?? "auto";

  if (room.status === "vacant" || room.status === "maintenance" || !contract) {
    return {
      currentInvoice: null,
      openOverdueTotal: 0,
      remainingBalance: 0,
      hasPartialPayment: false,
      isDueSoon: false,
      isOverdue: false,
      contractStatus: "none",
      contractDaysDelta: 0,
      statusOverride: "auto",
      urgency: "gray",
      urgencyReasons: [room.status === "maintenance" ? "Maintenance" : "Vacant"],
    };
  }

  const sorted = [...invoices].sort((a, b) =>
    b.billing_month.localeCompare(a.billing_month)
  );

  const overdueInvoices = sorted.filter(
    (inv) => inv.balance_due > 0 && inv.due_date < todayIso
  );
  const openOverdueTotal = overdueInvoices.reduce(
    (sum, inv) => sum + Number(inv.balance_due),
    0
  );

  // Pick the most actionable invoice to display/log payment on:
  // 1) Oldest overdue invoice if any, else 2) newest unpaid/partial invoice, else 3) latest invoice
  const oldestOverdue =
    overdueInvoices.length > 0
      ? overdueInvoices[overdueInvoices.length - 1]
      : null;
  const latestOpen = sorted.find((inv) => inv.balance_due > 0) ?? null;
  const currentInvoice = oldestOverdue ?? latestOpen ?? sorted[0] ?? null;

  const remainingBalance = sorted.reduce(
    (sum, inv) => sum + Math.max(0, Number(inv.balance_due)),
    0
  );

  let isOverdue = overdueInvoices.length > 0;
  let hasPartialPayment = sorted.some(
    (inv) => Number(inv.total_paid) > 0 && Number(inv.balance_due) > 0
  );

  let isDueSoon = sorted.some((inv) => {
    if (Number(inv.balance_due) <= 0) return false;
    const days = diffCalendarDays(todayIso, inv.due_date);
    return days >= 0 && days <= 3;
  });

  const { status: contractStatus, daysDelta: contractDaysDelta } =
    getContractHealth(contract, todayIso);

  const urgencyReasons: string[] = [];
  let urgency: CardUrgency = "green";

  if (statusOverride === "paid") {
    urgency = "green";
    isOverdue = false;
    hasPartialPayment = false;
    isDueSoon = false;
    urgencyReasons.push("Force Paid (Override)");
  } else if (statusOverride === "overdue") {
    urgency = "red";
    isOverdue = true;
    urgencyReasons.push("Force Overdue (Override)");
  } else if (statusOverride === "partial") {
    urgency = "amber";
    hasPartialPayment = true;
    isOverdue = false;
    urgencyReasons.push("Force Partial (Override)");
  } else {
    if (isOverdue) urgencyReasons.push("Overdue payment");
    if (contractStatus === "holdover")
      urgencyReasons.push("Expired - Holdover");
    if (hasPartialPayment) urgencyReasons.push("Partial payment");
    if (isDueSoon) urgencyReasons.push("Due within 3 days");
    if (contractStatus === "expiring") {
      urgencyReasons.push(`Contract expiring in ${contractDaysDelta}d`);
    }

    if (isOverdue || contractStatus === "holdover") {
      urgency = "red";
    } else if (
      hasPartialPayment ||
      isDueSoon ||
      contractStatus === "expiring"
    ) {
      urgency = "amber";
    } else {
      urgencyReasons.push("Paid & Active");
    }
  }

  return {
    currentInvoice,
    openOverdueTotal,
    remainingBalance,
    hasPartialPayment,
    isDueSoon,
    isOverdue,
    contractStatus,
    contractDaysDelta,
    statusOverride,
    urgency,
    urgencyReasons,
  };
}

export function formatOrdinal(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);
}

export function formatShortDate(iso: string): string {
  const d = parseIsoDate(iso);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatBillingMonth(iso: string): string {
  const d = parseIsoDate(iso);
  return d.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function computeDashboardKPIs(
  cards: DashboardRoomCard[],
  todayIso: string = getTodayIso()
): DashboardKPIs {
  const d = parseIsoDate(todayIso);
  const currentMonthIso = `${d.getUTCFullYear()}-${String(
    d.getUTCMonth() + 1
  ).padStart(2, "0")}-01`;

  let expectedThisMonth = 0;
  let collectedThisMonth = 0;
  let totalOverdue = 0;
  let contractsNeedingAction = 0;

  for (const card of cards) {
    if (card.contract && card.room.status === "occupied") {
      const thisMonthInv = card.invoices.find(
        (inv) => inv.billing_month.slice(0, 10) === currentMonthIso
      );
      if (thisMonthInv) {
        expectedThisMonth += Number(thisMonthInv.total_due);
        collectedThisMonth += Math.min(
          Number(thisMonthInv.total_paid),
          Number(thisMonthInv.total_due)
        );
      } else {
        expectedThisMonth += Number(card.contract.monthly_rent);
      }

      totalOverdue += card.openOverdueTotal;

      if (
        card.contractStatus === "expiring" ||
        card.contractStatus === "holdover"
      ) {
        contractsNeedingAction += 1;
      }
    }
  }

  return {
    expectedThisMonth: Math.round(expectedThisMonth * 100) / 100,
    collectedThisMonth: Math.round(collectedThisMonth * 100) / 100,
    totalOverdue: Math.round(totalOverdue * 100) / 100,
    contractsNeedingAction,
  };
}
