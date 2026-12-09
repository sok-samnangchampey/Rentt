import {
  calculateEndDateIso,
  formatIsoDateUtc,
  getTodayIso,
  parseIsoDate,
} from "@/lib/billing";
import type {
  Contract,
  InvoiceBalance,
  Payment,
  PaymentStatus,
  Room,
  Tenant,
} from "@/types/database";

interface RawInvoice {
  id: string;
  contract_id: string;
  billing_month: string;
  due_date: string;
  rent_amount: number;
  extra_fees: number;
  created_at: string;
}

export interface DemoStoreState {
  rooms: Room[];
  tenants: Tenant[];
  contracts: Contract[];
  invoices: RawInvoice[];
  payments: Payment[];
}

function addDaysIso(baseIso: string, days: number): string {
  const d = parseIsoDate(baseIso);
  d.setUTCDate(d.getUTCDate() + days);
  return formatIsoDateUtc(d);
}

function addMonthsIso(baseIso: string, months: number): string {
  const d = parseIsoDate(baseIso);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const day = d.getUTCDate();
  const targetYear = y + Math.floor(m / 12);
  const targetMonth = ((m % 12) + 12) % 12;
  const lastDay = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0)
  ).getUTCDate();
  return formatIsoDateUtc(
    new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay)))
  );
}

function createInitialDemoState(): DemoStoreState {
  const today = getTodayIso();
  const todayDate = parseIsoDate(today);
  const monthStart = `${todayDate.getUTCFullYear()}-${String(
    todayDate.getUTCMonth() + 1
  ).padStart(2, "0")}-01`;
  const prevMonthDate = new Date(
    Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() - 1, 1)
  );
  const prevMonth = formatIsoDateUtc(prevMonthDate);
  const nowTs = new Date().toISOString();

  const rooms: Room[] = [
    { id: 1, room_number: "101", base_rent: 450, status: "occupied" },
    { id: 2, room_number: "102", base_rent: 450, status: "occupied" },
    { id: 3, room_number: "103", base_rent: 480, status: "occupied" },
    { id: 4, room_number: "104", base_rent: 480, status: "occupied" },
    { id: 5, room_number: "105", base_rent: 500, status: "occupied" },
    { id: 6, room_number: "106", base_rent: 500, status: "occupied" },
    { id: 7, room_number: "107", base_rent: 520, status: "occupied" },
    { id: 8, room_number: "108", base_rent: 520, status: "occupied" },
    { id: 9, room_number: "109", base_rent: 550, status: "occupied" },
    { id: 10, room_number: "110", base_rent: 550, status: "occupied" },
    { id: 11, room_number: "111", base_rent: 580, status: "occupied" },
    { id: 12, room_number: "112", base_rent: 600, status: "occupied" },
    { id: 13, room_number: "113", base_rent: 480, status: "vacant" },
    { id: 14, room_number: "114", base_rent: 520, status: "vacant" },
  ];

  const tenants: Tenant[] = [
    {
      id: "t-101",
      full_name: "Somchai Prasert",
      phone: "+66 81-234-1001",
      id_type: "national_id",
      id_number: "1-1005-00234-51-2",
      id_document_path: "demo/somchai-id.png",
      notes: "Prefers bank transfer, usually pays in 2 installments",
      created_at: nowTs,
    },
    {
      id: "t-102",
      full_name: "Elena Rostova",
      phone: "+66 82-345-1002",
      id_type: "passport",
      id_number: "PA8839201",
      id_document_path: "demo/elena-passport.png",
      notes: "Remote designer, quiet tenant",
      created_at: nowTs,
    },
    {
      id: "t-103",
      full_name: "Nattapong Chaiya",
      phone: "+66 83-456-1003",
      id_type: "national_id",
      id_number: "1-1012-00871-19-4",
      id_document_path: null,
      notes: "Has motorbike parking slot #3",
      created_at: nowTs,
    },
    {
      id: "t-104",
      full_name: "Marcus Vance",
      phone: "+66 84-567-1004",
      id_type: "passport",
      id_number: "US55102938",
      id_document_path: "demo/marcus-passport.png",
      notes: "Contract expired — asked to extend month-to-month",
      created_at: nowTs,
    },
    {
      id: "t-105",
      full_name: "Ploy Srisuk",
      phone: "+66 85-678-1005",
      id_type: "national_id",
      id_number: "1-1009-00412-88-7",
      id_document_path: "demo/ploy-id.png",
      notes: "Pays partial cash on 1st and remainder mid-month",
      created_at: nowTs,
    },
    {
      id: "t-106",
      full_name: "Daniel Kim",
      phone: "+66 86-789-1006",
      id_type: "passport",
      id_number: "KR9920144",
      id_document_path: null,
      notes: "Always pays on time",
      created_at: nowTs,
    },
    {
      id: "t-107",
      full_name: "Amina Al-Mansoor",
      phone: "+66 87-890-1007",
      id_type: "passport",
      id_number: "AE4410922",
      id_document_path: "demo/amina-passport.png",
      notes: "Lease expiring soon — follow up about renewal",
      created_at: nowTs,
    },
    {
      id: "t-108",
      full_name: "Wichai Thongdee",
      phone: "+66 88-901-1008",
      id_type: "national_id",
      id_number: "1-1002-00918-33-1",
      id_document_path: null,
      notes: "Works night shift, contact via message",
      created_at: nowTs,
    },
    {
      id: "t-109",
      full_name: "Hannah Lindqvist",
      phone: "+66 89-012-1009",
      id_type: "passport",
      id_number: "SE7721903",
      id_document_path: "demo/hannah-passport.png",
      notes: "12-month lease, prompt bank transfers",
      created_at: nowTs,
    },
    {
      id: "t-110",
      full_name: "Kittisak Boonmee",
      phone: "+66 90-123-1010",
      id_type: "national_id",
      id_number: "1-1018-00554-12-9",
      id_document_path: null,
      notes: "Occasionally pays extra utility fee separately",
      created_at: nowTs,
    },
    {
      id: "t-111",
      full_name: "Priya Sharma",
      phone: "+66 91-234-1011",
      id_type: "passport",
      id_number: "IN6630188",
      id_document_path: "demo/priya-passport.png",
      notes: "Needs invoice receipt for employer",
      created_at: nowTs,
    },
    {
      id: "t-112",
      full_name: "Lucas Ferreira",
      phone: "+66 92-345-1012",
      id_type: "passport",
      id_number: "BR3301944",
      id_document_path: "demo/lucas-passport.png",
      notes: "Corner suite, 12-month term",
      created_at: nowTs,
    },
  ];

  const makeContract = (
    id: string,
    room_id: number,
    tenant_id: string,
    start_date: string,
    duration_months: 6 | 12,
    monthly_due_day: number,
    monthly_rent: number
  ): Contract => ({
    id,
    room_id,
    tenant_id,
    start_date,
    duration_months,
    end_date: calculateEndDateIso(start_date, duration_months),
    monthly_due_day,
    monthly_rent,
    deposit_amount: monthly_rent * 2,
    is_active: true,
    created_at: nowTs,
  });

  const dueInTwoDaysDay = parseIsoDate(addDaysIso(today, 2)).getUTCDate();

  const contracts: Contract[] = [
    makeContract("c-101", 1, "t-101", addMonthsIso(today, -4), 12, 5, 450),
    makeContract("c-102", 2, "t-102", addMonthsIso(today, -3), 12, 2, 450),
    makeContract("c-103", 3, "t-103", addMonthsIso(today, -2), 6, 3, 480),
    // Holdover: ended 14 days ago
    makeContract(
      "c-104",
      4,
      "t-104",
      addDaysIso(addMonthsIso(today, -6), -14),
      6,
      10,
      480
    ),
    makeContract("c-105", 5, "t-105", addMonthsIso(today, -5), 12, 18, 500),
    makeContract(
      "c-106",
      6,
      "t-106",
      addMonthsIso(today, -1),
      6,
      dueInTwoDaysDay,
      500
    ),
    // Expiring in 16 days
    makeContract(
      "c-107",
      7,
      "t-107",
      addDaysIso(addMonthsIso(today, -6), 16),
      6,
      12,
      520
    ),
    makeContract("c-108", 8, "t-108", addMonthsIso(today, -4), 12, 15, 520),
    makeContract("c-109", 9, "t-109", addMonthsIso(today, -2), 12, 20, 550),
    makeContract("c-110", 10, "t-110", addMonthsIso(today, -3), 6, 25, 550),
    // Expiring in 24 days
    makeContract(
      "c-111",
      11,
      "t-111",
      addDaysIso(addMonthsIso(today, -12), 24),
      12,
      28,
      580
    ),
    makeContract("c-112", 12, "t-112", addMonthsIso(today, -1), 12, 31, 600),
  ];

  const invoices: RawInvoice[] = [
    {
      id: "inv-101-prev",
      contract_id: "c-101",
      billing_month: prevMonth,
      due_date: addDaysIso(prevMonth, 4),
      rent_amount: 450,
      extra_fees: 30,
      created_at: nowTs,
    },
    {
      id: "inv-101-cur",
      contract_id: "c-101",
      billing_month: monthStart,
      due_date: addDaysIso(today, -6),
      rent_amount: 450,
      extra_fees: 35,
      created_at: nowTs,
    },
    {
      id: "inv-102-cur",
      contract_id: "c-102",
      billing_month: monthStart,
      due_date: addDaysIso(today, -4),
      rent_amount: 450,
      extra_fees: 25,
      created_at: nowTs,
    },
    {
      id: "inv-103-cur",
      contract_id: "c-103",
      billing_month: monthStart,
      due_date: addDaysIso(today, -5),
      rent_amount: 480,
      extra_fees: 30,
      created_at: nowTs,
    },
    {
      id: "inv-104-cur",
      contract_id: "c-104",
      billing_month: monthStart,
      due_date: addDaysIso(today, 3),
      rent_amount: 480,
      extra_fees: 20,
      created_at: nowTs,
    },
    {
      id: "inv-105-cur",
      contract_id: "c-105",
      billing_month: monthStart,
      due_date: addDaysIso(today, 8),
      rent_amount: 500,
      extra_fees: 40,
      created_at: nowTs,
    },
    {
      id: "inv-106-cur",
      contract_id: "c-106",
      billing_month: monthStart,
      due_date: addDaysIso(today, 2),
      rent_amount: 500,
      extra_fees: 25,
      created_at: nowTs,
    },
    {
      id: "inv-107-cur",
      contract_id: "c-107",
      billing_month: monthStart,
      due_date: addDaysIso(today, 5),
      rent_amount: 520,
      extra_fees: 30,
      created_at: nowTs,
    },
    {
      id: "inv-108-cur",
      contract_id: "c-108",
      billing_month: monthStart,
      due_date: addDaysIso(today, 6),
      rent_amount: 520,
      extra_fees: 35,
      created_at: nowTs,
    },
    {
      id: "inv-109-cur",
      contract_id: "c-109",
      billing_month: monthStart,
      due_date: addDaysIso(today, 10),
      rent_amount: 550,
      extra_fees: 40,
      created_at: nowTs,
    },
    {
      id: "inv-110-cur",
      contract_id: "c-110",
      billing_month: monthStart,
      due_date: addDaysIso(today, 12),
      rent_amount: 550,
      extra_fees: 45,
      created_at: nowTs,
    },
    {
      id: "inv-111-cur",
      contract_id: "c-111",
      billing_month: monthStart,
      due_date: addDaysIso(today, 15),
      rent_amount: 580,
      extra_fees: 40,
      created_at: nowTs,
    },
    {
      id: "inv-112-cur",
      contract_id: "c-112",
      billing_month: monthStart,
      due_date: addDaysIso(today, 18),
      rent_amount: 600,
      extra_fees: 50,
      created_at: nowTs,
    },
  ];

  const payments: Payment[] = [
    {
      id: "p-101-prev",
      invoice_id: "inv-101-prev",
      payment_date: addDaysIso(prevMonth, 3),
      amount_paid: 480,
      method: "bank_transfer",
      notes: "Previous month settled",
      created_at: nowTs,
    },
    {
      id: "p-101-1",
      invoice_id: "inv-101-cur",
      payment_date: addDaysIso(today, -7),
      amount_paid: 150,
      method: "bank_transfer",
      notes: "First installment",
      created_at: nowTs,
    },
    {
      id: "p-101-2",
      invoice_id: "inv-101-cur",
      payment_date: addDaysIso(today, -3),
      amount_paid: 100,
      method: "cash",
      notes: "Second partial installment",
      created_at: nowTs,
    },
    {
      id: "p-102-1",
      invoice_id: "inv-102-cur",
      payment_date: addDaysIso(today, -5),
      amount_paid: 475,
      method: "bank_transfer",
      notes: "Rent + water/electric",
      created_at: nowTs,
    },
    {
      id: "p-104-1",
      invoice_id: "inv-104-cur",
      payment_date: today,
      amount_paid: 500,
      method: "bank_transfer",
      notes: "Paid during holdover period",
      created_at: nowTs,
    },
    {
      id: "p-105-1",
      invoice_id: "inv-105-cur",
      payment_date: addDaysIso(today, -2),
      amount_paid: 200,
      method: "cash",
      notes: "Installment 1",
      created_at: nowTs,
    },
    {
      id: "p-105-2",
      invoice_id: "inv-105-cur",
      payment_date: today,
      amount_paid: 100,
      method: "bank_transfer",
      notes: "Installment 2",
      created_at: nowTs,
    },
    {
      id: "p-107-1",
      invoice_id: "inv-107-cur",
      payment_date: addDaysIso(today, -1),
      amount_paid: 550,
      method: "bank_transfer",
      notes: "Paid in full",
      created_at: nowTs,
    },
    {
      id: "p-108-1",
      invoice_id: "inv-108-cur",
      payment_date: addDaysIso(today, -4),
      amount_paid: 300,
      method: "bank_transfer",
      notes: "First half",
      created_at: nowTs,
    },
    {
      id: "p-108-2",
      invoice_id: "inv-108-cur",
      payment_date: addDaysIso(today, -1),
      amount_paid: 255,
      method: "cash",
      notes: "Final balance",
      created_at: nowTs,
    },
    {
      id: "p-109-1",
      invoice_id: "inv-109-cur",
      payment_date: addDaysIso(today, -2),
      amount_paid: 590,
      method: "bank_transfer",
      notes: "Paid early",
      created_at: nowTs,
    },
    {
      id: "p-110-1",
      invoice_id: "inv-110-cur",
      payment_date: today,
      amount_paid: 300,
      method: "cash",
      notes: "Partial rent payment",
      created_at: nowTs,
    },
    {
      id: "p-111-1",
      invoice_id: "inv-111-cur",
      payment_date: addDaysIso(today, -1),
      amount_paid: 620,
      method: "bank_transfer",
      notes: "Monthly rent + utilities",
      created_at: nowTs,
    },
    {
      id: "p-112-1",
      invoice_id: "inv-112-cur",
      payment_date: addDaysIso(today, -2),
      amount_paid: 650,
      method: "bank_transfer",
      notes: "Settled in full",
      created_at: nowTs,
    },
  ];

  return { rooms, tenants, contracts, invoices, payments };
}

const globalForDemo = globalThis as unknown as {
  __apt14DemoStore?: DemoStoreState;
};

export function getDemoStore(): DemoStoreState {
  if (!globalForDemo.__apt14DemoStore) {
    globalForDemo.__apt14DemoStore = createInitialDemoState();
  }
  return globalForDemo.__apt14DemoStore;
}

export function computeDemoInvoiceBalances(
  store: DemoStoreState
): InvoiceBalance[] {
  const today = getTodayIso();
  return store.invoices.map((inv) => {
    const totalDue = Number(inv.rent_amount) + Number(inv.extra_fees);
    const totalPaid = store.payments
      .filter((p) => p.invoice_id === inv.id)
      .reduce((sum, p) => sum + Number(p.amount_paid), 0);
    const balanceDue = Math.max(0, totalDue - totalPaid);
    let paymentStatus: PaymentStatus = "unpaid";
    if (totalPaid >= totalDue) {
      paymentStatus = "paid";
    } else if (inv.due_date < today) {
      paymentStatus = "overdue";
    } else if (totalPaid > 0) {
      paymentStatus = "partial";
    }

    return {
      invoice_id: inv.id,
      contract_id: inv.contract_id,
      billing_month: inv.billing_month,
      due_date: inv.due_date,
      rent_amount: Number(inv.rent_amount),
      extra_fees: Number(inv.extra_fees),
      total_due: totalDue,
      total_paid: totalPaid,
      balance_due: balanceDue,
      payment_status: paymentStatus,
      created_at: inv.created_at,
    };
  });
}
