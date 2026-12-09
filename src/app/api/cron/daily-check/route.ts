import { NextResponse } from "next/server";
import {
  computeInvoiceBalances,
  getContractHealth,
  getTodayIso,
  getUpcomingInvoiceCandidate,
  type RawInvoiceRow,
  type RawPaymentAmountRow,
} from "@/lib/billing";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/config";

function isAuthorizedCronRequest(request: Request): boolean {
  const expectedSecret = process.env.CRON_SECRET;
  if (!expectedSecret) return false;

  const authHeader = request.headers.get("authorization");
  const customHeader = request.headers.get("x-cron-secret");

  if (authHeader === `Bearer ${expectedSecret}`) return true;
  if (customHeader === expectedSecret) return true;
  return false;
}

async function runDailyCheck(request: Request) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return NextResponse.json(
      { error: "Supabase service credentials are not configured." },
      { status: 500 }
    );
  }

  const supabase = createAdminClient();
  const todayIso = getTodayIso();

  // 1. Fetch all active contracts with room, tenant, and owner user_id
  const { data: activeContracts, error: contractsError } = await supabase
    .from("contracts")
    .select(
      "id, user_id, room_id, tenant_id, start_date, end_date, duration_months, monthly_due_day, monthly_rent, is_active, rooms(room_number), tenants(full_name)"
    )
    .eq("is_active", true);

  if (contractsError) {
    return NextResponse.json(
      { error: contractsError.message },
      { status: 500 }
    );
  }

  const createdInvoices: Array<{
    invoice_id: string;
    contract_id: string;
    room_number: string | null;
    billing_month: string;
    due_date: string;
    rent_amount: number;
  }> = [];

  const expiringContracts: Array<{
    contract_id: string;
    room_number: string | null;
    tenant_name: string | null;
    end_date: string;
    days_remaining: number;
  }> = [];

  const holdoverContracts: Array<{
    contract_id: string;
    room_number: string | null;
    tenant_name: string | null;
    end_date: string;
    days_past_expiration: number;
  }> = [];

  // 2. Loop active contracts: generate upcoming invoices within 5 days (with 29–31 month-end clamping)
  for (const contract of activeContracts ?? []) {
    const roomInfo = Array.isArray(contract.rooms)
      ? contract.rooms[0]
      : contract.rooms;
    const tenantInfo = Array.isArray(contract.tenants)
      ? contract.tenants[0]
      : contract.tenants;

    const roomNumber = roomInfo?.room_number
      ? String(roomInfo.room_number)
      : null;
    const tenantName = tenantInfo?.full_name
      ? String(tenantInfo.full_name)
      : null;

    // Check upcoming due date within 5 days
    const candidate = getUpcomingInvoiceCandidate(
      todayIso,
      Number(contract.monthly_due_day),
      5
    );

    if (candidate) {
      const { data: inserted, error: insertErr } = await supabase
        .from("invoices")
        .upsert(
          {
            user_id: contract.user_id,
            contract_id: contract.id,
            billing_month: candidate.billingMonth,
            due_date: candidate.dueDate,
            rent_amount: Number(contract.monthly_rent),
            extra_fees: 0,
          },
          {
            onConflict: "contract_id,billing_month",
            ignoreDuplicates: true,
          }
        )
        .select("id, contract_id, billing_month, due_date, rent_amount");

      if (!insertErr && inserted && inserted.length > 0) {
        const row = inserted[0];
        createdInvoices.push({
          invoice_id: String(row.id),
          contract_id: String(row.contract_id),
          room_number: roomNumber,
          billing_month: String(row.billing_month),
          due_date: String(row.due_date),
          rent_amount: Number(row.rent_amount),
        });
      }
    }

    // Check contract expiration / holdover status
    const health = getContractHealth(
      { end_date: String(contract.end_date), is_active: true },
      todayIso
    );

    if (health.status === "holdover") {
      holdoverContracts.push({
        contract_id: String(contract.id),
        room_number: roomNumber,
        tenant_name: tenantName,
        end_date: String(contract.end_date),
        days_past_expiration: health.daysDelta,
      });
    } else if (health.status === "expiring") {
      expiringContracts.push({
        contract_id: String(contract.id),
        room_number: roomNumber,
        tenant_name: tenantName,
        end_date: String(contract.end_date),
        days_remaining: health.daysDelta,
      });
    }
  }

  // 3. Query past-due invoices and their payments directly, then compute overdue balances in TypeScript
  const { data: pastDueInvoices, error: pastDueError } = await supabase
    .from("invoices")
    .select("id, contract_id, billing_month, due_date, rent_amount, extra_fees, total_due, created_at")
    .lt("due_date", todayIso)
    .order("due_date", { ascending: true });

  if (pastDueError) {
    return NextResponse.json(
      { error: pastDueError.message },
      { status: 500 }
    );
  }

  const pastDueIds = (pastDueInvoices ?? []).map((inv) => String(inv.id));
  let pastDuePayments: RawPaymentAmountRow[] = [];

  if (pastDueIds.length > 0) {
    const { data: payRows, error: payError } = await supabase
      .from("payments")
      .select("invoice_id, amount_paid")
      .in("invoice_id", pastDueIds);

    if (payError) {
      return NextResponse.json(
        { error: payError.message },
        { status: 500 }
      );
    }
    pastDuePayments = (payRows ?? []) as RawPaymentAmountRow[];
  }

  const overdueRows = computeInvoiceBalances(
    (pastDueInvoices ?? []) as RawInvoiceRow[],
    pastDuePayments,
    todayIso
  )
    .filter((inv) => inv.payment_status === "overdue")
    .map((inv) => ({
      invoice_id: inv.invoice_id,
      contract_id: inv.contract_id,
      billing_month: inv.billing_month,
      due_date: inv.due_date,
      total_due: inv.total_due,
      total_paid: inv.total_paid,
      balance_due: inv.balance_due,
      payment_status: inv.payment_status,
    }));

  return NextResponse.json({
    ok: true,
    ran_at: new Date().toISOString(),
    checked_date: todayIso,
    summary: {
      active_contracts_checked: activeContracts?.length ?? 0,
      newly_created_invoices_count: createdInvoices.length,
      overdue_invoices_count: overdueRows?.length ?? 0,
      expiring_contracts_count: expiringContracts.length,
      holdover_contracts_count: holdoverContracts.length,
    },
    created_invoices: createdInvoices,
    overdue_invoices: overdueRows ?? [],
    expiring_contracts: expiringContracts,
    holdover_contracts: holdoverContracts,
  });
}

export async function GET(request: Request) {
  return runDailyCheck(request);
}

export async function POST(request: Request) {
  return runDailyCheck(request);
}
