import {
  computeDashboardKPIs,
  computeInvoiceBalances,
  getTodayIso,
  resolveRoomUrgency,
  type RawInvoiceRow,
} from "@/lib/billing";
import { computeDemoInvoiceBalances, getDemoStore } from "@/lib/demo-store";
import { getStatusOverrides } from "@/lib/status-overrides";
import { isDemoModeEnabled } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type {
  Contract,
  ContractWithTenant,
  DashboardData,
  DashboardRoomCard,
  InvoiceBalance,
  InvoiceWithPayments,
  Payment,
  Room,
  RoomDetailData,
  StatusOverride,
  Tenant,
  TenantDirectoryItem,
} from "@/types/database";

function buildDashboardFromRecords(params: {
  rooms: Room[];
  contracts: Contract[];
  tenants: Tenant[];
  invoices: InvoiceBalance[];
  payments: Payment[];
  statusOverrides: Record<number, StatusOverride>;
  isDemoMode: boolean;
}): DashboardData {
  const todayIso = getTodayIso();

  const tenantMap = new Map<string, Tenant>();
  for (const t of params.tenants) tenantMap.set(t.id, t);

  const activeContractByRoom = new Map<number, Contract>();
  for (const c of params.contracts) {
    if (c.is_active) activeContractByRoom.set(c.room_id, c);
  }

  const paymentsByInvoice = new Map<string, Payment[]>();
  for (const p of params.payments) {
    const list = paymentsByInvoice.get(p.invoice_id) ?? [];
    list.push(p);
    paymentsByInvoice.set(p.invoice_id, list);
  }
  for (const list of paymentsByInvoice.values()) {
    list.sort((a, b) => b.payment_date.localeCompare(a.payment_date));
  }

  const invoicesByContract = new Map<string, InvoiceWithPayments[]>();
  for (const inv of params.invoices) {
    const list = invoicesByContract.get(inv.contract_id) ?? [];
    list.push({
      ...inv,
      payments: paymentsByInvoice.get(inv.invoice_id) ?? [],
    });
    invoicesByContract.set(inv.contract_id, list);
  }
  for (const list of invoicesByContract.values()) {
    list.sort((a, b) => b.billing_month.localeCompare(a.billing_month));
  }

  const sortedRooms = [...params.rooms].sort((a, b) =>
    a.room_number.localeCompare(b.room_number, undefined, { numeric: true })
  );

  const cards: DashboardRoomCard[] = sortedRooms.map((room) => {
    const contract = activeContractByRoom.get(room.id) ?? null;
    const tenant = contract ? tenantMap.get(contract.tenant_id) ?? null : null;
    const contractInvoices = contract
      ? invoicesByContract.get(contract.id) ?? []
      : [];

    const resolved = resolveRoomUrgency({
      room,
      contract,
      invoices: contractInvoices,
      todayIso,
      statusOverride: params.statusOverrides[room.id] ?? "auto",
    });

    return {
      room,
      contract,
      tenant,
      invoices: contractInvoices,
      ...resolved,
    };
  });

  return {
    rooms: cards,
    kpis: computeDashboardKPIs(cards, todayIso),
    isDemoMode: params.isDemoMode,
  };
}

export async function getDashboardData(): Promise<DashboardData> {
  const statusOverrides = await getStatusOverrides();

  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    return buildDashboardFromRecords({
      rooms: store.rooms,
      contracts: store.contracts,
      tenants: store.tenants,
      invoices: computeDemoInvoiceBalances(store),
      payments: store.payments,
      statusOverrides,
      isDemoMode: true,
    });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      rooms: [],
      kpis: {
        expectedThisMonth: 0,
        collectedThisMonth: 0,
        totalOverdue: 0,
        contractsNeedingAction: 0,
      },
      isDemoMode: false,
    };
  }

  const [roomsRes, contractsRes, tenantsRes, invoicesRes, paymentsRes] =
    await Promise.all([
      supabase
        .from("rooms")
        .select("*")
        .eq("user_id", user.id)
        .order("room_number", { ascending: true }),
      supabase
        .from("contracts")
        .select("*")
        .eq("user_id", user.id)
        .eq("is_active", true),
      supabase.from("tenants").select("*").eq("user_id", user.id),
      supabase
        .from("invoices")
        .select(
          "id, contract_id, billing_month, due_date, rent_amount, extra_fees, total_due, created_at"
        )
        .eq("user_id", user.id)
        .order("billing_month", { ascending: false }),
      supabase
        .from("payments")
        .select("*")
        .eq("user_id", user.id)
        .order("payment_date", { ascending: false }),
    ]);

  if (roomsRes.error) throw new Error(roomsRes.error.message);
  if (contractsRes.error) throw new Error(contractsRes.error.message);
  if (tenantsRes.error) throw new Error(tenantsRes.error.message);
  if (invoicesRes.error) throw new Error(invoicesRes.error.message);
  if (paymentsRes.error) throw new Error(paymentsRes.error.message);

  const rooms: Room[] = (roomsRes.data ?? []).map((r) => ({
    id: Number(r.id),
    room_number: String(r.room_number),
    base_rent: Number(r.base_rent),
    status: r.status as Room["status"],
  }));

  const contracts: Contract[] = (contractsRes.data ?? []).map((c) => ({
    id: String(c.id),
    room_id: Number(c.room_id),
    tenant_id: String(c.tenant_id),
    start_date: String(c.start_date),
    duration_months: Number(c.duration_months) as 6 | 12,
    end_date: String(c.end_date),
    monthly_due_day: Number(c.monthly_due_day),
    monthly_rent: Number(c.monthly_rent),
    deposit_amount: Number(c.deposit_amount),
    is_active: Boolean(c.is_active),
    created_at: String(c.created_at),
  }));

  const tenants: Tenant[] = (tenantsRes.data ?? []).map((t) => ({
    id: String(t.id),
    full_name: String(t.full_name),
    phone: String(t.phone ?? ""),
    id_type: t.id_type as Tenant["id_type"],
    id_number: String(t.id_number),
    id_document_path: t.id_document_path ? String(t.id_document_path) : null,
    notes: t.notes ? String(t.notes) : null,
    created_at: String(t.created_at),
  }));

  const payments: Payment[] = (paymentsRes.data ?? []).map((p) => ({
    id: String(p.id),
    invoice_id: String(p.invoice_id),
    payment_date: String(p.payment_date),
    amount_paid: Number(p.amount_paid),
    method: p.method as Payment["method"],
    notes: p.notes ? String(p.notes) : null,
    created_at: String(p.created_at),
  }));

  const invoices = computeInvoiceBalances(
    (invoicesRes.data ?? []) as RawInvoiceRow[],
    payments
  );

  return buildDashboardFromRecords({
    rooms,
    contracts,
    tenants,
    invoices,
    payments,
    statusOverrides,
    isDemoMode: false,
  });
}

export async function getRoomDetailData(
  roomId: number
): Promise<RoomDetailData | null> {
  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    const room = store.rooms.find((r) => r.id === roomId);
    if (!room) return null;

    const tenantMap = new Map(store.tenants.map((t) => [t.id, t]));
    const roomContracts: ContractWithTenant[] = store.contracts
      .filter((c) => c.room_id === roomId)
      .sort((a, b) => b.start_date.localeCompare(a.start_date))
      .map((c) => ({
        ...c,
        tenant: tenantMap.get(c.tenant_id)!,
      }))
      .filter((c) => Boolean(c.tenant));

    const activeContract = roomContracts.find((c) => c.is_active) ?? null;
    const pastContracts = roomContracts.filter((c) => !c.is_active);

    const contractIds = new Set(roomContracts.map((c) => c.id));
    const balances = computeDemoInvoiceBalances(store)
      .filter((inv) => contractIds.has(inv.contract_id))
      .sort((a, b) => b.billing_month.localeCompare(a.billing_month));

    const invoices: InvoiceWithPayments[] = balances.map((inv) => ({
      ...inv,
      payments: store.payments
        .filter((p) => p.invoice_id === inv.invoice_id)
        .sort((a, b) => b.payment_date.localeCompare(a.payment_date)),
    }));

    return {
      room,
      activeContract,
      pastContracts,
      invoices,
      allTenants: [...store.tenants].sort((a, b) =>
        a.full_name.localeCompare(b.full_name)
      ),
      isDemoMode: true,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [roomRes, contractsRes, tenantsRes] = await Promise.all([
    supabase
      .from("rooms")
      .select("*")
      .eq("id", roomId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("contracts")
      .select("*")
      .eq("room_id", roomId)
      .eq("user_id", user.id)
      .order("start_date", { ascending: false }),
    supabase
      .from("tenants")
      .select("*")
      .eq("user_id", user.id)
      .order("full_name", { ascending: true }),
  ]);

  if (roomRes.error) throw new Error(roomRes.error.message);
  if (!roomRes.data) return null;
  if (contractsRes.error) throw new Error(contractsRes.error.message);
  if (tenantsRes.error) throw new Error(tenantsRes.error.message);

  const room: Room = {
    id: Number(roomRes.data.id),
    room_number: String(roomRes.data.room_number),
    base_rent: Number(roomRes.data.base_rent),
    status: roomRes.data.status as Room["status"],
  };

  const allTenants: Tenant[] = (tenantsRes.data ?? []).map((t) => ({
    id: String(t.id),
    full_name: String(t.full_name),
    phone: String(t.phone ?? ""),
    id_type: t.id_type as Tenant["id_type"],
    id_number: String(t.id_number),
    id_document_path: t.id_document_path ? String(t.id_document_path) : null,
    notes: t.notes ? String(t.notes) : null,
    created_at: String(t.created_at),
  }));

  const tenantMap = new Map(allTenants.map((t) => [t.id, t]));

  const roomContracts: ContractWithTenant[] = (contractsRes.data ?? [])
    .map((c) => ({
      id: String(c.id),
      room_id: Number(c.room_id),
      tenant_id: String(c.tenant_id),
      start_date: String(c.start_date),
      duration_months: Number(c.duration_months) as 6 | 12,
      end_date: String(c.end_date),
      monthly_due_day: Number(c.monthly_due_day),
      monthly_rent: Number(c.monthly_rent),
      deposit_amount: Number(c.deposit_amount),
      is_active: Boolean(c.is_active),
      created_at: String(c.created_at),
      tenant: tenantMap.get(String(c.tenant_id))!,
    }))
    .filter((c) => Boolean(c.tenant));

  const activeContract = roomContracts.find((c) => c.is_active) ?? null;
  const pastContracts = roomContracts.filter((c) => !c.is_active);
  const contractIds = roomContracts.map((c) => c.id);

  let invoices: InvoiceWithPayments[] = [];
  if (contractIds.length > 0) {
    const invRes = await supabase
      .from("invoices")
      .select(
        "id, contract_id, billing_month, due_date, rent_amount, extra_fees, total_due, created_at"
      )
      .eq("user_id", user.id)
      .in("contract_id", contractIds)
      .order("billing_month", { ascending: false });

    if (invRes.error) throw new Error(invRes.error.message);

    const rawInvoices = (invRes.data ?? []) as RawInvoiceRow[];
    const invoiceIds = rawInvoices.map((inv) => String(inv.id));

    const allPayments: Payment[] = [];
    const paymentsByInvoice = new Map<string, Payment[]>();
    if (invoiceIds.length > 0) {
      const payRes = await supabase
        .from("payments")
        .select("*")
        .eq("user_id", user.id)
        .in("invoice_id", invoiceIds)
        .order("payment_date", { ascending: false });

      if (payRes.error) throw new Error(payRes.error.message);

      for (const p of payRes.data ?? []) {
        const payment: Payment = {
          id: String(p.id),
          invoice_id: String(p.invoice_id),
          payment_date: String(p.payment_date),
          amount_paid: Number(p.amount_paid),
          method: p.method as Payment["method"],
          notes: p.notes ? String(p.notes) : null,
          created_at: String(p.created_at),
        };
        allPayments.push(payment);
        const list = paymentsByInvoice.get(payment.invoice_id) ?? [];
        list.push(payment);
        paymentsByInvoice.set(payment.invoice_id, list);
      }
    }

    const balances = computeInvoiceBalances(rawInvoices, allPayments);
    invoices = balances.map((inv) => ({
      ...inv,
      payments: paymentsByInvoice.get(inv.invoice_id) ?? [],
    }));
  }

  return {
    room,
    activeContract,
    pastContracts,
    invoices,
    allTenants,
    isDemoMode: false,
  };
}

export async function getTenantDirectory(): Promise<{
  tenants: TenantDirectoryItem[];
  isDemoMode: boolean;
}> {
  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    const roomById = new Map(store.rooms.map((r) => [r.id, r]));
    const activeRoomByTenant = new Map<
      string,
      { id: number; room_number: string }
    >();

    for (const c of store.contracts) {
      if (c.is_active) {
        const room = roomById.get(c.room_id);
        if (room) {
          activeRoomByTenant.set(c.tenant_id, {
            id: room.id,
            room_number: room.room_number,
          });
        }
      }
    }

    const tenants: TenantDirectoryItem[] = [...store.tenants]
      .sort((a, b) => a.full_name.localeCompare(b.full_name))
      .map((t) => ({
        ...t,
        currentRoom: activeRoomByTenant.get(t.id) ?? null,
      }));

    return { tenants, isDemoMode: true };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { tenants: [], isDemoMode: false };
  }

  const [tenantsRes, contractsRes, roomsRes] = await Promise.all([
    supabase
      .from("tenants")
      .select("*")
      .eq("user_id", user.id)
      .order("full_name", { ascending: true }),
    supabase
      .from("contracts")
      .select("tenant_id, room_id")
      .eq("user_id", user.id)
      .eq("is_active", true),
    supabase.from("rooms").select("id, room_number").eq("user_id", user.id),
  ]);

  if (tenantsRes.error) throw new Error(tenantsRes.error.message);
  if (contractsRes.error) throw new Error(contractsRes.error.message);
  if (roomsRes.error) throw new Error(roomsRes.error.message);

  const roomById = new Map<number, string>();
  for (const r of roomsRes.data ?? []) {
    roomById.set(Number(r.id), String(r.room_number));
  }

  const activeRoomByTenant = new Map<
    string,
    { id: number; room_number: string }
  >();
  for (const c of contractsRes.data ?? []) {
    const roomId = Number(c.room_id);
    const roomNumber = roomById.get(roomId);
    if (roomNumber) {
      activeRoomByTenant.set(String(c.tenant_id), {
        id: roomId,
        room_number: roomNumber,
      });
    }
  }

  const tenants: TenantDirectoryItem[] = (tenantsRes.data ?? []).map((t) => ({
    id: String(t.id),
    full_name: String(t.full_name),
    phone: String(t.phone ?? ""),
    id_type: t.id_type as Tenant["id_type"],
    id_number: String(t.id_number),
    id_document_path: t.id_document_path ? String(t.id_document_path) : null,
    notes: t.notes ? String(t.notes) : null,
    created_at: String(t.created_at),
    currentRoom: activeRoomByTenant.get(String(t.id)) ?? null,
  }));

  return { tenants, isDemoMode: false };
}
