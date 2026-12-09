"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  calculateEndDateIso,
  formatIsoDateUtc,
  getClampedDueDate,
  getTodayIso,
  parseIsoDate,
} from "@/lib/billing";
import { getDemoStore } from "@/lib/demo-store";
import { setRoomStatusOverride } from "@/lib/status-overrides";
import { isDemoModeEnabled } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type {
  IdType,
  PaymentMethod,
  RoomStatus,
  StatusOverride,
} from "@/types/database";

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

async function requireAuthenticatedClient() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      supabase: null,
      user: null,
      error: "Unauthorized. Please sign in again.",
    } as const;
  }

  return { supabase, user, error: null } as const;
}

export async function signOutAction(): Promise<void> {
  if (!isDemoModeEnabled()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}

export async function logPaymentAction(input: {
  invoiceId: string;
  roomId?: number;
  amountPaid: number;
  paymentDate: string;
  method: PaymentMethod;
  notes?: string;
}): Promise<ActionResult<{ paymentId: string }>> {
  const amount = Number(input.amountPaid);
  if (!input.invoiceId || Number.isNaN(amount) || amount <= 0) {
    return { ok: false, error: "Payment amount must be greater than zero." };
  }

  const paymentDate = input.paymentDate || getTodayIso();
  const notes = input.notes?.trim() || null;

  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    const id = `p-demo-${Date.now()}`;
    store.payments.push({
      id,
      invoice_id: input.invoiceId,
      payment_date: paymentDate,
      amount_paid: amount,
      method: input.method,
      notes,
      created_at: new Date().toISOString(),
    });
    revalidatePath("/");
    if (input.roomId) revalidatePath(`/rooms/${input.roomId}`);
    return { ok: true, data: { paymentId: id } };
  }

  const auth = await requireAuthenticatedClient();
  if (!auth.supabase || !auth.user) return { ok: false, error: auth.error };
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("payments")
    .insert({
      user_id: user.id,
      invoice_id: input.invoiceId,
      payment_date: paymentDate,
      amount_paid: amount,
      method: input.method,
      notes,
    })
    .select("id")
    .single();

  if (error) return { ok: false, error: error.message };

  revalidatePath("/");
  if (input.roomId) revalidatePath(`/rooms/${input.roomId}`);
  return { ok: true, data: { paymentId: String(data.id) } };
}

export async function markInvoicePaidAction(input: {
  invoiceId: string;
  roomId: number;
  method?: PaymentMethod;
}): Promise<
  ActionResult<{
    paymentId: string;
    amountPaid: number;
    paymentDate: string;
    method: PaymentMethod;
    notes: string;
  }>
> {
  if (!input.invoiceId) {
    return { ok: false, error: "Invoice ID is required." };
  }

  const paymentDate = getTodayIso();
  const method: PaymentMethod = input.method ?? "bank_transfer";
  const notes = "Marked as fully paid";

  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    const inv = store.invoices.find((i) => i.id === input.invoiceId);
    if (!inv) return { ok: false, error: "Invoice not found." };

    const totalDue = Number(inv.rent_amount) + Number(inv.extra_fees);
    const totalPaid = store.payments
      .filter((p) => p.invoice_id === inv.id)
      .reduce((sum, p) => sum + Number(p.amount_paid), 0);
    const remaining = Math.round((totalDue - totalPaid) * 100) / 100;

    if (remaining <= 0) {
      return { ok: false, error: "This invoice is already paid in full." };
    }

    const paymentId = `p-demo-${Date.now()}`;
    store.payments.push({
      id: paymentId,
      invoice_id: inv.id,
      payment_date: paymentDate,
      amount_paid: remaining,
      method,
      notes,
      created_at: new Date().toISOString(),
    });

    revalidatePath("/");
    revalidatePath(`/rooms/${input.roomId}`);
    return {
      ok: true,
      data: { paymentId, amountPaid: remaining, paymentDate, method, notes },
    };
  }

  const auth = await requireAuthenticatedClient();
  if (!auth.supabase || !auth.user) return { ok: false, error: auth.error };
  const { supabase, user } = auth;

  const [invRes, payRes] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, rent_amount, extra_fees, total_due")
      .eq("id", input.invoiceId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("payments")
      .select("amount_paid")
      .eq("invoice_id", input.invoiceId)
      .eq("user_id", user.id),
  ]);

  if (invRes.error) return { ok: false, error: invRes.error.message };
  if (!invRes.data) return { ok: false, error: "Invoice not found." };
  if (payRes.error) return { ok: false, error: payRes.error.message };

  const totalDue =
    invRes.data.total_due !== null && invRes.data.total_due !== undefined
      ? Number(invRes.data.total_due)
      : Number(invRes.data.rent_amount) + Number(invRes.data.extra_fees);

  const totalPaid = (payRes.data ?? []).reduce(
    (sum, p) => sum + Number(p.amount_paid ?? 0),
    0
  );
  const remaining = Math.round((totalDue - totalPaid) * 100) / 100;

  if (remaining <= 0) {
    return { ok: false, error: "This invoice is already paid in full." };
  }

  const { data: inserted, error: insertErr } = await supabase
    .from("payments")
    .insert({
      user_id: user.id,
      invoice_id: input.invoiceId,
      payment_date: paymentDate,
      amount_paid: remaining,
      method,
      notes,
    })
    .select("id")
    .single();

  if (insertErr) return { ok: false, error: insertErr.message };

  revalidatePath("/");
  revalidatePath(`/rooms/${input.roomId}`);
  return {
    ok: true,
    data: {
      paymentId: String(inserted.id),
      amountPaid: remaining,
      paymentDate,
      method,
      notes,
    },
  };
}

export async function updatePaymentAction(input: {
  paymentId: string;
  roomId: number;
  amountPaid: number;
  paymentDate: string;
  method: PaymentMethod;
  notes?: string;
}): Promise<ActionResult> {
  const amount = Number(input.amountPaid);
  if (!input.paymentId || Number.isNaN(amount) || amount <= 0) {
    return { ok: false, error: "Payment amount must be greater than zero." };
  }

  const paymentDate = input.paymentDate || getTodayIso();
  const notes = input.notes?.trim() || null;

  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    const existing = store.payments.find((p) => p.id === input.paymentId);
    if (!existing) return { ok: false, error: "Payment not found." };
    existing.amount_paid = amount;
    existing.payment_date = paymentDate;
    existing.method = input.method;
    existing.notes = notes;
    revalidatePath("/");
    revalidatePath(`/rooms/${input.roomId}`);
    return { ok: true };
  }

  const auth = await requireAuthenticatedClient();
  if (!auth.supabase || !auth.user) return { ok: false, error: auth.error };
  const { supabase, user } = auth;

  const { error } = await supabase
    .from("payments")
    .update({
      amount_paid: amount,
      payment_date: paymentDate,
      method: input.method,
      notes,
    })
    .eq("id", input.paymentId)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: error.message };

  revalidatePath("/");
  revalidatePath(`/rooms/${input.roomId}`);
  return { ok: true };
}

export async function deletePaymentAction(input: {
  paymentId: string;
  roomId: number;
}): Promise<ActionResult> {
  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    store.payments = store.payments.filter((p) => p.id !== input.paymentId);
    revalidatePath("/");
    revalidatePath(`/rooms/${input.roomId}`);
    return { ok: true };
  }

  const auth = await requireAuthenticatedClient();
  if (!auth.supabase || !auth.user) return { ok: false, error: auth.error };
  const { supabase, user } = auth;

  const { error } = await supabase
    .from("payments")
    .delete()
    .eq("id", input.paymentId)
    .eq("user_id", user.id);

  if (error) return { ok: false, error: error.message };

  revalidatePath("/");
  revalidatePath(`/rooms/${input.roomId}`);
  return { ok: true };
}

export async function renewContractAction(input: {
  roomId: number;
  oldContractId: string;
  tenantId: string;
  startDate: string;
  durationMonths: 6 | 12;
  monthlyDueDay: number;
  monthlyRent: number;
  depositAmount: number;
}): Promise<ActionResult> {
  if (input.durationMonths !== 6 && input.durationMonths !== 12) {
    return { ok: false, error: "Contract duration must be 6 or 12 months." };
  }
  if (input.monthlyDueDay < 1 || input.monthlyDueDay > 31) {
    return { ok: false, error: "Monthly due day must be between 1 and 31." };
  }
  if (input.monthlyRent < 0 || input.depositAmount < 0) {
    return { ok: false, error: "Rent and deposit must be non-negative." };
  }

  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    for (const c of store.contracts) {
      if (c.id === input.oldContractId || c.room_id === input.roomId) {
        c.is_active = false;
      }
    }
    store.contracts.push({
      id: `c-demo-${Date.now()}`,
      room_id: input.roomId,
      tenant_id: input.tenantId,
      start_date: input.startDate,
      duration_months: input.durationMonths,
      end_date: calculateEndDateIso(input.startDate, input.durationMonths),
      monthly_due_day: input.monthlyDueDay,
      monthly_rent: input.monthlyRent,
      deposit_amount: input.depositAmount,
      is_active: true,
      created_at: new Date().toISOString(),
    });
    const room = store.rooms.find((r) => r.id === input.roomId);
    if (room) room.status = "occupied";
    revalidatePath("/");
    revalidatePath(`/rooms/${input.roomId}`);
    return { ok: true };
  }

  const auth = await requireAuthenticatedClient();
  if (!auth.supabase || !auth.user) return { ok: false, error: auth.error };
  const { supabase, user } = auth;

  const { error: closeErr } = await supabase
    .from("contracts")
    .update({ is_active: false })
    .eq("id", input.oldContractId)
    .eq("user_id", user.id);

  if (closeErr) return { ok: false, error: closeErr.message };

  const { error: insertErr } = await supabase.from("contracts").insert({
    user_id: user.id,
    room_id: input.roomId,
    tenant_id: input.tenantId,
    start_date: input.startDate,
    duration_months: input.durationMonths,
    monthly_due_day: input.monthlyDueDay,
    monthly_rent: input.monthlyRent,
    deposit_amount: input.depositAmount,
    is_active: true,
  });

  if (insertErr) {
    await supabase
      .from("contracts")
      .update({ is_active: true })
      .eq("id", input.oldContractId)
      .eq("user_id", user.id);
    return { ok: false, error: insertErr.message };
  }

  await supabase
    .from("rooms")
    .update({ status: "occupied" })
    .eq("id", input.roomId)
    .eq("user_id", user.id);

  revalidatePath("/");
  revalidatePath(`/rooms/${input.roomId}`);
  return { ok: true };
}

export async function moveOutAction(input: {
  roomId: number;
  contractId: string;
}): Promise<ActionResult> {
  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    const contract = store.contracts.find((c) => c.id === input.contractId);
    if (contract) contract.is_active = false;
    const room = store.rooms.find((r) => r.id === input.roomId);
    if (room) room.status = "vacant";
    await setRoomStatusOverride(input.roomId, "auto");

    revalidatePath("/");
    revalidatePath(`/rooms/${input.roomId}`);
    revalidatePath("/tenants");
    return { ok: true };
  }

  const auth = await requireAuthenticatedClient();
  if (!auth.supabase || !auth.user) return { ok: false, error: auth.error };
  const { supabase, user } = auth;

  const { error: contractErr } = await supabase
    .from("contracts")
    .update({ is_active: false })
    .eq("id", input.contractId)
    .eq("user_id", user.id);

  if (contractErr) return { ok: false, error: contractErr.message };

  const { error: roomErr } = await supabase
    .from("rooms")
    .update({ status: "vacant" })
    .eq("id", input.roomId)
    .eq("user_id", user.id);

  if (roomErr) return { ok: false, error: roomErr.message };

  await setRoomStatusOverride(input.roomId, "auto");

  revalidatePath("/");
  revalidatePath(`/rooms/${input.roomId}`);
  revalidatePath("/tenants");
  return { ok: true };
}

export async function assignTenantContractAction(input: {
  roomId: number;
  tenantId: string;
  startDate: string;
  durationMonths: 6 | 12;
  monthlyDueDay: number;
  monthlyRent: number;
  depositAmount: number;
}): Promise<ActionResult> {
  if (!input.tenantId) {
    return { ok: false, error: "Please select a tenant." };
  }

  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    for (const c of store.contracts) {
      if (c.room_id === input.roomId) c.is_active = false;
    }
    store.contracts.push({
      id: `c-demo-${Date.now()}`,
      room_id: input.roomId,
      tenant_id: input.tenantId,
      start_date: input.startDate,
      duration_months: input.durationMonths,
      end_date: calculateEndDateIso(input.startDate, input.durationMonths),
      monthly_due_day: input.monthlyDueDay,
      monthly_rent: input.monthlyRent,
      deposit_amount: input.depositAmount,
      is_active: true,
      created_at: new Date().toISOString(),
    });
    const room = store.rooms.find((r) => r.id === input.roomId);
    if (room) room.status = "occupied";

    revalidatePath("/");
    revalidatePath(`/rooms/${input.roomId}`);
    revalidatePath("/tenants");
    return { ok: true };
  }

  const auth = await requireAuthenticatedClient();
  if (!auth.supabase || !auth.user) return { ok: false, error: auth.error };
  const { supabase, user } = auth;

  await supabase
    .from("contracts")
    .update({ is_active: false })
    .eq("room_id", input.roomId)
    .eq("user_id", user.id)
    .eq("is_active", true);

  const { error: insertErr } = await supabase.from("contracts").insert({
    user_id: user.id,
    room_id: input.roomId,
    tenant_id: input.tenantId,
    start_date: input.startDate,
    duration_months: input.durationMonths,
    monthly_due_day: input.monthlyDueDay,
    monthly_rent: input.monthlyRent,
    deposit_amount: input.depositAmount,
    is_active: true,
  });

  if (insertErr) return { ok: false, error: insertErr.message };

  const { error: roomErr } = await supabase
    .from("rooms")
    .update({ status: "occupied" })
    .eq("id", input.roomId)
    .eq("user_id", user.id);

  if (roomErr) return { ok: false, error: roomErr.message };

  revalidatePath("/");
  revalidatePath(`/rooms/${input.roomId}`);
  revalidatePath("/tenants");
  return { ok: true };
}

export async function upsertInvoiceAction(input: {
  invoiceId?: string;
  roomId: number;
  contractId: string;
  billingMonth: string; // YYYY-MM or YYYY-MM-01
  dueDate: string;
  rentAmount: number;
  extraFees: number;
}): Promise<ActionResult> {
  const normalizedBillingMonth =
    input.billingMonth.length === 7
      ? `${input.billingMonth}-01`
      : `${input.billingMonth.slice(0, 7)}-01`;

  const rentAmount = Number(input.rentAmount);
  const extraFees = Number(input.extraFees);

  if (
    Number.isNaN(rentAmount) ||
    rentAmount < 0 ||
    Number.isNaN(extraFees) ||
    extraFees < 0
  ) {
    return {
      ok: false,
      error: "Rent and extra fees must be valid non-negative numbers.",
    };
  }

  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    if (input.invoiceId) {
      const existing = store.invoices.find((i) => i.id === input.invoiceId);
      if (!existing) return { ok: false, error: "Invoice not found." };
      existing.billing_month = normalizedBillingMonth;
      existing.due_date = input.dueDate;
      existing.rent_amount = rentAmount;
      existing.extra_fees = extraFees;
    } else {
      const dup = store.invoices.find(
        (i) =>
          i.contract_id === input.contractId &&
          i.billing_month === normalizedBillingMonth
      );
      if (dup) {
        return {
          ok: false,
          error: "An invoice for this billing month already exists.",
        };
      }
      store.invoices.push({
        id: `inv-demo-${Date.now()}`,
        contract_id: input.contractId,
        billing_month: normalizedBillingMonth,
        due_date: input.dueDate,
        rent_amount: rentAmount,
        extra_fees: extraFees,
        created_at: new Date().toISOString(),
      });
    }
    revalidatePath("/");
    revalidatePath(`/rooms/${input.roomId}`);
    return { ok: true };
  }

  const auth = await requireAuthenticatedClient();
  if (!auth.supabase || !auth.user) return { ok: false, error: auth.error };
  const { supabase, user } = auth;

  if (input.invoiceId) {
    const { error } = await supabase
      .from("invoices")
      .update({
        billing_month: normalizedBillingMonth,
        due_date: input.dueDate,
        rent_amount: rentAmount,
        extra_fees: extraFees,
      })
      .eq("id", input.invoiceId)
      .eq("user_id", user.id);

    if (error) return { ok: false, error: error.message };
  } else {
    const { error } = await supabase.from("invoices").insert({
      user_id: user.id,
      contract_id: input.contractId,
      billing_month: normalizedBillingMonth,
      due_date: input.dueDate,
      rent_amount: rentAmount,
      extra_fees: extraFees,
    });

    if (error) return { ok: false, error: error.message };
  }

  revalidatePath("/");
  revalidatePath(`/rooms/${input.roomId}`);
  return { ok: true };
}

export async function saveTenantAction(input: {
  id?: string;
  fullName: string;
  phone: string;
  idType: IdType;
  idNumber: string;
  notes?: string;
  idDocumentPath?: string | null;
}): Promise<ActionResult<{ id: string }>> {
  const fullName = input.fullName.trim();
  const idNumber = input.idNumber.trim();
  if (!fullName || !idNumber) {
    return {
      ok: false,
      error: "Full name and ID/Passport number are required.",
    };
  }

  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    if (input.id) {
      const existing = store.tenants.find((t) => t.id === input.id);
      if (!existing) return { ok: false, error: "Tenant not found." };
      existing.full_name = fullName;
      existing.phone = input.phone.trim();
      existing.id_type = input.idType;
      existing.id_number = idNumber;
      existing.notes = input.notes?.trim() || null;
      if (input.idDocumentPath !== undefined) {
        existing.id_document_path = input.idDocumentPath;
      }
      revalidatePath("/tenants");
      revalidatePath("/");
      return { ok: true, data: { id: existing.id } };
    }

    const newId = `t-demo-${Date.now()}`;
    store.tenants.push({
      id: newId,
      full_name: fullName,
      phone: input.phone.trim(),
      id_type: input.idType,
      id_number: idNumber,
      id_document_path: input.idDocumentPath ?? null,
      notes: input.notes?.trim() || null,
      created_at: new Date().toISOString(),
    });
    revalidatePath("/tenants");
    revalidatePath("/");
    return { ok: true, data: { id: newId } };
  }

  const auth = await requireAuthenticatedClient();
  if (!auth.supabase || !auth.user) return { ok: false, error: auth.error };
  const { supabase, user } = auth;

  const payload: Record<string, unknown> = {
    full_name: fullName,
    phone: input.phone.trim(),
    id_type: input.idType,
    id_number: idNumber,
    notes: input.notes?.trim() || null,
  };
  if (input.idDocumentPath !== undefined) {
    payload.id_document_path = input.idDocumentPath;
  }

  if (input.id) {
    const { error } = await supabase
      .from("tenants")
      .update(payload)
      .eq("id", input.id)
      .eq("user_id", user.id);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/tenants");
    revalidatePath("/");
    return { ok: true, data: { id: input.id } };
  }

  const { data, error } = await supabase
    .from("tenants")
    .insert({ ...payload, user_id: user.id })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };

  revalidatePath("/tenants");
  revalidatePath("/");
  return { ok: true, data: { id: String(data.id) } };
}

export async function createRoomAction(input: {
  roomNumber: string;
  baseRent: number;
  status: RoomStatus;
}): Promise<ActionResult<{ id: number }>> {
  const roomNumber = input.roomNumber.trim();
  const baseRent = Number(input.baseRent);

  if (!roomNumber) {
    return { ok: false, error: "Room number is required." };
  }
  if (Number.isNaN(baseRent) || baseRent < 0) {
    return {
      ok: false,
      error: "Base rent must be a valid non-negative number.",
    };
  }

  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    if (
      store.rooms.some(
        (r) => r.room_number.toLowerCase() === roomNumber.toLowerCase()
      )
    ) {
      return { ok: false, error: `Room ${roomNumber} already exists.` };
    }
    const nextId = store.rooms.reduce((max, r) => Math.max(max, r.id), 0) + 1;
    store.rooms.push({
      id: nextId,
      room_number: roomNumber,
      base_rent: baseRent,
      status: input.status,
    });
    revalidatePath("/");
    return { ok: true, data: { id: nextId } };
  }

  const auth = await requireAuthenticatedClient();
  if (!auth.supabase || !auth.user) return { ok: false, error: auth.error };
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("rooms")
    .insert({
      user_id: user.id,
      room_number: roomNumber,
      base_rent: baseRent,
      status: input.status,
    })
    .select("id")
    .single();

  if (error) {
    if (
      error.message.toLowerCase().includes("duplicate") ||
      error.code === "23505"
    ) {
      return { ok: false, error: `Room ${roomNumber} already exists.` };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath("/");
  return { ok: true, data: { id: Number(data.id) } };
}

export async function initializeStarterRoomsAction(
  count = 14
): Promise<ActionResult<{ createdCount: number }>> {
  const roomCount = Math.min(Math.max(1, Math.trunc(count)), 50);

  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    let createdCount = 0;
    for (let i = 1; i <= roomCount; i++) {
      const roomNumber = String(100 + i);
      if (!store.rooms.some((r) => r.room_number === roomNumber)) {
        const nextId =
          store.rooms.reduce((max, r) => Math.max(max, r.id), 0) + 1;
        store.rooms.push({
          id: nextId,
          room_number: roomNumber,
          base_rent: 500,
          status: "vacant",
        });
        createdCount += 1;
      }
    }
    revalidatePath("/");
    return { ok: true, data: { createdCount } };
  }

  const auth = await requireAuthenticatedClient();
  if (!auth.supabase || !auth.user) return { ok: false, error: auth.error };
  const { supabase, user } = auth;

  const starterRows = Array.from({ length: roomCount }, (_, idx) => ({
    user_id: user.id,
    room_number: String(101 + idx),
    base_rent: 500,
    status: "vacant" as const,
  }));

  const { data, error } = await supabase
    .from("rooms")
    .upsert(starterRows, {
      onConflict: "user_id,room_number",
      ignoreDuplicates: true,
    })
    .select("id");

  if (error) return { ok: false, error: error.message };

  revalidatePath("/");
  return { ok: true, data: { createdCount: data?.length ?? roomCount } };
}

export async function updateRoomAndLeaseAction(input: {
  roomId: number;
  roomNumber: string;
  roomStatus: RoomStatus;
  baseRent: number;
  statusOverride?: StatusOverride;
  tenant?: {
    id?: string;
    fullName: string;
    phone: string;
    idType: IdType;
    idNumber: string;
    notes?: string;
  } | null;
  contract?: {
    id?: string;
    monthlyRent: number;
    monthlyDueDay: number;
    startDate: string;
    durationMonths: 6 | 12;
  } | null;
  invoice?: {
    id?: string;
    rentAmount: number;
    extraFees: number;
  } | null;
}): Promise<ActionResult> {
  const roomNumber = input.roomNumber.trim();
  const baseRent = Number(input.baseRent);

  if (!roomNumber) {
    return { ok: false, error: "Room number is required." };
  }
  if (Number.isNaN(baseRent) || baseRent < 0) {
    return { ok: false, error: "Base rent must be a non-negative number." };
  }

  if (input.contract) {
    if (
      input.contract.durationMonths !== 6 &&
      input.contract.durationMonths !== 12
    ) {
      return {
        ok: false,
        error: "Lease duration must be 6 or 12 months.",
      };
    }
    if (
      input.contract.monthlyDueDay < 1 ||
      input.contract.monthlyDueDay > 31
    ) {
      return {
        ok: false,
        error: "Monthly due day must be between 1 and 31.",
      };
    }
    if (
      Number.isNaN(Number(input.contract.monthlyRent)) ||
      Number(input.contract.monthlyRent) < 0
    ) {
      return { ok: false, error: "Monthly rent must be non-negative." };
    }
  }

  if (input.invoice) {
    if (
      Number.isNaN(Number(input.invoice.rentAmount)) ||
      Number(input.invoice.rentAmount) < 0 ||
      Number.isNaN(Number(input.invoice.extraFees)) ||
      Number(input.invoice.extraFees) < 0
    ) {
      return {
        ok: false,
        error: "Invoice rent and extra fees must be non-negative.",
      };
    }
  }

  const todayIso = getTodayIso();
  const todayDate = parseIsoDate(todayIso);
  const currentMonthStart = `${todayDate.getUTCFullYear()}-${String(
    todayDate.getUTCMonth() + 1
  ).padStart(2, "0")}-01`;

  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    const room = store.rooms.find((r) => r.id === input.roomId);
    if (!room) return { ok: false, error: "Room not found." };

    room.room_number = roomNumber;
    room.status = input.roomStatus;
    room.base_rent = baseRent;

    let resolvedTenantId = input.tenant?.id;
    if (input.tenant) {
      const fullName = input.tenant.fullName.trim();
      const idNumber = input.tenant.idNumber.trim();
      if (resolvedTenantId) {
        const t = store.tenants.find((x) => x.id === resolvedTenantId);
        if (t && fullName && idNumber) {
          t.full_name = fullName;
          t.phone = input.tenant.phone.trim();
          t.id_type = input.tenant.idType;
          t.id_number = idNumber;
          t.notes = input.tenant.notes?.trim() || null;
        }
      } else if (input.roomStatus === "occupied" && fullName && idNumber) {
        resolvedTenantId = `t-demo-${Date.now()}`;
        store.tenants.push({
          id: resolvedTenantId,
          full_name: fullName,
          phone: input.tenant.phone.trim(),
          id_type: input.tenant.idType,
          id_number: idNumber,
          id_document_path: null,
          notes: input.tenant.notes?.trim() || null,
          created_at: new Date().toISOString(),
        });
      }
    }

    let resolvedContractId = input.contract?.id;
    if (input.roomStatus !== "occupied") {
      for (const c of store.contracts) {
        if (c.room_id === input.roomId && c.is_active) c.is_active = false;
      }
    } else if (input.contract) {
      if (resolvedContractId) {
        const c = store.contracts.find((x) => x.id === resolvedContractId);
        if (c) {
          c.monthly_rent = Number(input.contract.monthlyRent);
          c.monthly_due_day = Number(input.contract.monthlyDueDay);
          c.start_date = input.contract.startDate;
          c.duration_months = input.contract.durationMonths;
          c.end_date = calculateEndDateIso(
            input.contract.startDate,
            input.contract.durationMonths
          );
        }
      } else if (resolvedTenantId) {
        resolvedContractId = `c-demo-${Date.now()}`;
        store.contracts.push({
          id: resolvedContractId,
          room_id: input.roomId,
          tenant_id: resolvedTenantId,
          start_date: input.contract.startDate,
          duration_months: input.contract.durationMonths,
          end_date: calculateEndDateIso(
            input.contract.startDate,
            input.contract.durationMonths
          ),
          monthly_due_day: Number(input.contract.monthlyDueDay),
          monthly_rent: Number(input.contract.monthlyRent),
          deposit_amount: Number(input.contract.monthlyRent) * 2,
          is_active: true,
          created_at: new Date().toISOString(),
        });
      }
    }

    if (input.invoice && input.roomStatus === "occupied") {
      if (input.invoice.id) {
        const inv = store.invoices.find((x) => x.id === input.invoice!.id);
        if (inv) {
          inv.rent_amount = Number(input.invoice.rentAmount);
          inv.extra_fees = Number(input.invoice.extraFees);
        }
      } else if (resolvedContractId) {
        const dueDay = input.contract?.monthlyDueDay ?? 1;
        const dueDate = formatIsoDateUtc(
          getClampedDueDate(
            todayDate.getUTCFullYear(),
            todayDate.getUTCMonth(),
            dueDay
          )
        );
        store.invoices.push({
          id: `inv-demo-${Date.now()}`,
          contract_id: resolvedContractId,
          billing_month: currentMonthStart,
          due_date: dueDate,
          rent_amount: Number(input.invoice.rentAmount),
          extra_fees: Number(input.invoice.extraFees),
          created_at: new Date().toISOString(),
        });
      }
    }

    if (input.statusOverride !== undefined) {
      await setRoomStatusOverride(
        input.roomId,
        input.roomStatus === "occupied" ? input.statusOverride : "auto"
      );
    }

    revalidatePath("/");
    revalidatePath(`/rooms/${input.roomId}`);
    revalidatePath("/tenants");
    return { ok: true };
  }

  const auth = await requireAuthenticatedClient();
  if (!auth.supabase || !auth.user) return { ok: false, error: auth.error };
  const { supabase, user } = auth;

  // 1. Update room
  const { error: roomErr } = await supabase
    .from("rooms")
    .update({
      room_number: roomNumber,
      status: input.roomStatus,
      base_rent: baseRent,
    })
    .eq("id", input.roomId)
    .eq("user_id", user.id);

  if (roomErr) return { ok: false, error: roomErr.message };

  // 2. Update or create tenant
  let resolvedTenantId = input.tenant?.id;
  if (input.tenant) {
    const fullName = input.tenant.fullName.trim();
    const idNumber = input.tenant.idNumber.trim();

    if (resolvedTenantId) {
      if (!fullName || !idNumber) {
        return {
          ok: false,
          error: "Tenant full name and ID number are required.",
        };
      }
      const { error: tenantErr } = await supabase
        .from("tenants")
        .update({
          full_name: fullName,
          phone: input.tenant.phone.trim(),
          id_type: input.tenant.idType,
          id_number: idNumber,
          notes: input.tenant.notes?.trim() || null,
        })
        .eq("id", resolvedTenantId)
        .eq("user_id", user.id);

      if (tenantErr) return { ok: false, error: tenantErr.message };
    } else if (input.roomStatus === "occupied" && fullName && idNumber) {
      const { data: newTenant, error: createTenantErr } = await supabase
        .from("tenants")
        .insert({
          user_id: user.id,
          full_name: fullName,
          phone: input.tenant.phone.trim(),
          id_type: input.tenant.idType,
          id_number: idNumber,
          notes: input.tenant.notes?.trim() || null,
        })
        .select("id")
        .single();

      if (createTenantErr) {
        return { ok: false, error: createTenantErr.message };
      }
      resolvedTenantId = String(newTenant.id);
    }
  }

  // 3. Update, close, or create contract
  let resolvedContractId = input.contract?.id;
  if (input.roomStatus !== "occupied") {
    const { error: closeErr } = await supabase
      .from("contracts")
      .update({ is_active: false })
      .eq("room_id", input.roomId)
      .eq("user_id", user.id)
      .eq("is_active", true);

    if (closeErr) return { ok: false, error: closeErr.message };
  } else if (input.contract) {
    if (resolvedContractId) {
      const { error: contractErr } = await supabase
        .from("contracts")
        .update({
          monthly_rent: Number(input.contract.monthlyRent),
          monthly_due_day: Number(input.contract.monthlyDueDay),
          start_date: input.contract.startDate,
          duration_months: input.contract.durationMonths,
        })
        .eq("id", resolvedContractId)
        .eq("user_id", user.id);

      if (contractErr) return { ok: false, error: contractErr.message };
    } else if (resolvedTenantId) {
      const { data: newContract, error: createContractErr } = await supabase
        .from("contracts")
        .insert({
          user_id: user.id,
          room_id: input.roomId,
          tenant_id: resolvedTenantId,
          start_date: input.contract.startDate,
          duration_months: input.contract.durationMonths,
          monthly_due_day: Number(input.contract.monthlyDueDay),
          monthly_rent: Number(input.contract.monthlyRent),
          deposit_amount: Number(input.contract.monthlyRent) * 2,
          is_active: true,
        })
        .select("id")
        .single();

      if (createContractErr) {
        return { ok: false, error: createContractErr.message };
      }
      resolvedContractId = String(newContract.id);
    }
  }

  // 4. Update or create current invoice
  if (input.invoice && input.roomStatus === "occupied") {
    if (input.invoice.id) {
      const { error: invErr } = await supabase
        .from("invoices")
        .update({
          rent_amount: Number(input.invoice.rentAmount),
          extra_fees: Number(input.invoice.extraFees),
        })
        .eq("id", input.invoice.id)
        .eq("user_id", user.id);

      if (invErr) return { ok: false, error: invErr.message };
    } else if (resolvedContractId) {
      const dueDay = input.contract?.monthlyDueDay ?? 1;
      const dueDate = formatIsoDateUtc(
        getClampedDueDate(
          todayDate.getUTCFullYear(),
          todayDate.getUTCMonth(),
          dueDay
        )
      );
      const { error: upsertInvErr } = await supabase.from("invoices").upsert(
        {
          user_id: user.id,
          contract_id: resolvedContractId,
          billing_month: currentMonthStart,
          due_date: dueDate,
          rent_amount: Number(input.invoice.rentAmount),
          extra_fees: Number(input.invoice.extraFees),
        },
        { onConflict: "contract_id,billing_month" }
      );
      if (upsertInvErr) return { ok: false, error: upsertInvErr.message };
    }
  }

  if (input.statusOverride !== undefined) {
    await setRoomStatusOverride(
      input.roomId,
      input.roomStatus === "occupied" ? input.statusOverride : "auto"
    );
  }

  revalidatePath("/");
  revalidatePath(`/rooms/${input.roomId}`);
  revalidatePath("/tenants");
  return { ok: true };
}
