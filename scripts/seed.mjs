import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function cleanEnvValue(raw) {
  let value = String(raw ?? "").replace(/\r/g, "").trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  return value.replace(/\r/g, "").trim();
}

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!existsSync(envPath)) {
    console.warn("Warning: .env.local not found at", envPath);
    return;
  }

  const content = readFileSync(envPath, "utf8").replace(/^\uFEFF/, "");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const normalized = line.startsWith("export ") ? line.slice(7).trim() : line;
    const eqIdx = normalized.indexOf("=");
    if (eqIdx === -1) continue;

    const key = normalized.slice(0, eqIdx).trim();
    const value = cleanEnvValue(normalized.slice(eqIdx + 1));

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function getJwtRole(token) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8")
    );
    return typeof payload?.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

loadEnvLocal();

const supabaseUrl = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL);
const anonKey = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const serviceRoleKey = cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);

console.log(
  `Using SUPABASE_SERVICE_ROLE_KEY prefix: ${
    serviceRoleKey ? `${serviceRoleKey.slice(0, 15)}...` : "(missing)"
  }`
);

if (!supabaseUrl || supabaseUrl.includes("your-project-ref")) {
  console.error(
    "Error: NEXT_PUBLIC_SUPABASE_URL is missing or still a placeholder in .env.local"
  );
  process.exit(1);
}

if (
  !serviceRoleKey ||
  serviceRoleKey.includes("your-supabase-service-role-key")
) {
  console.error(
    "Error: SUPABASE_SERVICE_ROLE_KEY is missing or still a placeholder in .env.local"
  );
  process.exit(1);
}

if (anonKey && serviceRoleKey === anonKey) {
  console.error(
    "Error: SUPABASE_SERVICE_ROLE_KEY matches NEXT_PUBLIC_SUPABASE_ANON_KEY. Replace it with your Secret / service_role key from Supabase Dashboard -> Settings -> API."
  );
  process.exit(1);
}

if (serviceRoleKey.startsWith("sb_publishable_")) {
  console.error(
    "Error: SUPABASE_SERVICE_ROLE_KEY starts with 'sb_publishable_' (a publishable/anon key). Use your 'sb_secret_...' or legacy 'service_role' key instead."
  );
  process.exit(1);
}

const jwtRole = getJwtRole(serviceRoleKey);
if (jwtRole && jwtRole !== "service_role") {
  console.error(
    `Error: SUPABASE_SERVICE_ROLE_KEY JWT has role '${jwtRole}' instead of 'service_role'. Paste the service_role key from Supabase Dashboard -> Settings -> API.`
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const ROOMS = [
  { room_number: "101", base_rent: 450.0, status: "occupied" },
  { room_number: "102", base_rent: 450.0, status: "occupied" },
  { room_number: "103", base_rent: 480.0, status: "occupied" },
  { room_number: "104", base_rent: 480.0, status: "occupied" },
  { room_number: "105", base_rent: 500.0, status: "occupied" },
  { room_number: "106", base_rent: 500.0, status: "occupied" },
  { room_number: "107", base_rent: 520.0, status: "occupied" },
  { room_number: "108", base_rent: 520.0, status: "occupied" },
  { room_number: "109", base_rent: 550.0, status: "occupied" },
  { room_number: "110", base_rent: 550.0, status: "occupied" },
  { room_number: "111", base_rent: 580.0, status: "occupied" },
  { room_number: "112", base_rent: 600.0, status: "occupied" },
  { room_number: "113", base_rent: 480.0, status: "vacant" },
  { room_number: "114", base_rent: 520.0, status: "vacant" },
];

const TENANTS = [
  {
    id: "11111111-1111-4111-8111-000000000101",
    full_name: "Somchai Prasert",
    phone: "+66 81-234-1001",
    id_type: "national_id",
    id_number: "1-1005-00234-51-2",
    notes: "Prefers bank transfer, usually pays in 2 installments",
  },
  {
    id: "11111111-1111-4111-8111-000000000102",
    full_name: "Elena Rostova",
    phone: "+66 82-345-1002",
    id_type: "passport",
    id_number: "PA8839201",
    notes: "Remote designer, quiet tenant",
  },
  {
    id: "11111111-1111-4111-8111-000000000103",
    full_name: "Nattapong Chaiya",
    phone: "+66 83-456-1003",
    id_type: "national_id",
    id_number: "1-1012-00871-19-4",
    notes: "Has motorbike parking slot #3",
  },
  {
    id: "11111111-1111-4111-8111-000000000104",
    full_name: "Marcus Vance",
    phone: "+66 84-567-1004",
    id_type: "passport",
    id_number: "US55102938",
    notes: "Contract expired - asked to extend month-to-month",
  },
  {
    id: "11111111-1111-4111-8111-000000000105",
    full_name: "Ploy Srisuk",
    phone: "+66 85-678-1005",
    id_type: "national_id",
    id_number: "1-1009-00412-88-7",
    notes: "Pays partial cash early and remainder mid-month",
  },
  {
    id: "11111111-1111-4111-8111-000000000106",
    full_name: "Daniel Kim",
    phone: "+66 86-789-1006",
    id_type: "passport",
    id_number: "KR9920144",
    notes: "Always pays on time",
  },
  {
    id: "11111111-1111-4111-8111-000000000107",
    full_name: "Amina Al-Mansoor",
    phone: "+66 87-890-1007",
    id_type: "passport",
    id_number: "AE4410922",
    notes: "Lease expiring soon - follow up about renewal",
  },
  {
    id: "11111111-1111-4111-8111-000000000108",
    full_name: "Wichai Thongdee",
    phone: "+66 88-901-1008",
    id_type: "national_id",
    id_number: "1-1002-00918-33-1",
    notes: "Works night shift, contact via message",
  },
  {
    id: "11111111-1111-4111-8111-000000000109",
    full_name: "Hannah Lindqvist",
    phone: "+66 89-012-1009",
    id_type: "passport",
    id_number: "SE7721903",
    notes: "12-month lease, prompt bank transfers",
  },
  {
    id: "11111111-1111-4111-8111-000000000110",
    full_name: "Kittisak Boonmee",
    phone: "+66 90-123-1010",
    id_type: "national_id",
    id_number: "1-1018-00554-12-9",
    notes: "Occasionally pays extra utility fee separately",
  },
  {
    id: "11111111-1111-4111-8111-000000000111",
    full_name: "Priya Sharma",
    phone: "+66 91-234-1011",
    id_type: "passport",
    id_number: "IN6630188",
    notes: "Needs invoice receipt for employer",
  },
  {
    id: "11111111-1111-4111-8111-000000000112",
    full_name: "Lucas Ferreira",
    phone: "+66 92-345-1012",
    id_type: "passport",
    id_number: "BR3301944",
    notes: "Corner suite, 12-month term",
  },
];

const CONTRACTS_BY_ROOM = [
  {
    id: "22222222-2222-4222-8222-000000000101",
    room_number: "101",
    tenant_id: "11111111-1111-4111-8111-000000000101",
    start_date: "2026-08-01",
    duration_months: 12,
    monthly_due_day: 5,
    monthly_rent: 450.0,
    deposit_amount: 900.0,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-000000000102",
    room_number: "102",
    tenant_id: "11111111-1111-4111-8111-000000000102",
    start_date: "2026-09-01",
    duration_months: 12,
    monthly_due_day: 2,
    monthly_rent: 450.0,
    deposit_amount: 900.0,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-000000000103",
    room_number: "103",
    tenant_id: "11111111-1111-4111-8111-000000000103",
    start_date: "2026-10-01",
    duration_months: 6,
    monthly_due_day: 3,
    monthly_rent: 480.0,
    deposit_amount: 960.0,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-000000000104",
    room_number: "104",
    tenant_id: "11111111-1111-4111-8111-000000000104",
    start_date: "2026-05-23",
    duration_months: 6,
    monthly_due_day: 10,
    monthly_rent: 480.0,
    deposit_amount: 960.0,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-000000000105",
    room_number: "105",
    tenant_id: "11111111-1111-4111-8111-000000000105",
    start_date: "2026-07-01",
    duration_months: 12,
    monthly_due_day: 18,
    monthly_rent: 500.0,
    deposit_amount: 1000.0,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-000000000106",
    room_number: "106",
    tenant_id: "11111111-1111-4111-8111-000000000106",
    start_date: "2026-11-01",
    duration_months: 6,
    monthly_due_day: 9,
    monthly_rent: 500.0,
    deposit_amount: 1000.0,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-000000000107",
    room_number: "107",
    tenant_id: "11111111-1111-4111-8111-000000000107",
    start_date: "2026-06-23",
    duration_months: 6,
    monthly_due_day: 12,
    monthly_rent: 520.0,
    deposit_amount: 1040.0,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-000000000108",
    room_number: "108",
    tenant_id: "11111111-1111-4111-8111-000000000108",
    start_date: "2026-08-01",
    duration_months: 12,
    monthly_due_day: 15,
    monthly_rent: 520.0,
    deposit_amount: 1040.0,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-000000000109",
    room_number: "109",
    tenant_id: "11111111-1111-4111-8111-000000000109",
    start_date: "2026-10-01",
    duration_months: 12,
    monthly_due_day: 20,
    monthly_rent: 550.0,
    deposit_amount: 1100.0,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-000000000110",
    room_number: "110",
    tenant_id: "11111111-1111-4111-8111-000000000110",
    start_date: "2026-09-01",
    duration_months: 6,
    monthly_due_day: 25,
    monthly_rent: 550.0,
    deposit_amount: 1100.0,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-000000000111",
    room_number: "111",
    tenant_id: "11111111-1111-4111-8111-000000000111",
    start_date: "2025-12-31",
    duration_months: 12,
    monthly_due_day: 28,
    monthly_rent: 580.0,
    deposit_amount: 1160.0,
    is_active: true,
  },
  {
    id: "22222222-2222-4222-8222-000000000112",
    room_number: "112",
    tenant_id: "11111111-1111-4111-8111-000000000112",
    start_date: "2026-11-01",
    duration_months: 12,
    monthly_due_day: 31,
    monthly_rent: 600.0,
    deposit_amount: 1200.0,
    is_active: true,
  },
];

const INVOICES = [
  {
    id: "33333333-3333-4333-8333-000000000100",
    contract_id: "22222222-2222-4222-8222-000000000101",
    billing_month: "2026-11-01",
    due_date: "2026-11-05",
    rent_amount: 450.0,
    extra_fees: 30.0,
  },
  {
    id: "33333333-3333-4333-8333-000000000101",
    contract_id: "22222222-2222-4222-8222-000000000101",
    billing_month: "2026-12-01",
    due_date: "2026-12-01",
    rent_amount: 450.0,
    extra_fees: 35.0,
  },
  {
    id: "33333333-3333-4333-8333-000000000102",
    contract_id: "22222222-2222-4222-8222-000000000102",
    billing_month: "2026-12-01",
    due_date: "2026-12-02",
    rent_amount: 450.0,
    extra_fees: 25.0,
  },
  {
    id: "33333333-3333-4333-8333-000000000103",
    contract_id: "22222222-2222-4222-8222-000000000103",
    billing_month: "2026-12-01",
    due_date: "2026-12-03",
    rent_amount: 480.0,
    extra_fees: 30.0,
  },
  {
    id: "33333333-3333-4333-8333-000000000104",
    contract_id: "22222222-2222-4222-8222-000000000104",
    billing_month: "2026-12-01",
    due_date: "2026-12-10",
    rent_amount: 480.0,
    extra_fees: 20.0,
  },
  {
    id: "33333333-3333-4333-8333-000000000105",
    contract_id: "22222222-2222-4222-8222-000000000105",
    billing_month: "2026-12-01",
    due_date: "2026-12-18",
    rent_amount: 500.0,
    extra_fees: 40.0,
  },
  {
    id: "33333333-3333-4333-8333-000000000106",
    contract_id: "22222222-2222-4222-8222-000000000106",
    billing_month: "2026-12-01",
    due_date: "2026-12-09",
    rent_amount: 500.0,
    extra_fees: 25.0,
  },
  {
    id: "33333333-3333-4333-8333-000000000107",
    contract_id: "22222222-2222-4222-8222-000000000107",
    billing_month: "2026-12-01",
    due_date: "2026-12-12",
    rent_amount: 520.0,
    extra_fees: 30.0,
  },
  {
    id: "33333333-3333-4333-8333-000000000108",
    contract_id: "22222222-2222-4222-8222-000000000108",
    billing_month: "2026-12-01",
    due_date: "2026-12-15",
    rent_amount: 520.0,
    extra_fees: 35.0,
  },
  {
    id: "33333333-3333-4333-8333-000000000109",
    contract_id: "22222222-2222-4222-8222-000000000109",
    billing_month: "2026-12-01",
    due_date: "2026-12-20",
    rent_amount: 550.0,
    extra_fees: 40.0,
  },
  {
    id: "33333333-3333-4333-8333-000000000110",
    contract_id: "22222222-2222-4222-8222-000000000110",
    billing_month: "2026-12-01",
    due_date: "2026-12-25",
    rent_amount: 550.0,
    extra_fees: 45.0,
  },
  {
    id: "33333333-3333-4333-8333-000000000111",
    contract_id: "22222222-2222-4222-8222-000000000111",
    billing_month: "2026-12-01",
    due_date: "2026-12-28",
    rent_amount: 580.0,
    extra_fees: 40.0,
  },
  {
    id: "33333333-3333-4333-8333-000000000112",
    contract_id: "22222222-2222-4222-8222-000000000112",
    billing_month: "2026-12-01",
    due_date: "2026-12-31",
    rent_amount: 600.0,
    extra_fees: 50.0,
  },
];

const PAYMENTS = [
  {
    invoice_id: "33333333-3333-4333-8333-000000000100",
    payment_date: "2026-11-04",
    amount_paid: 480.0,
    method: "bank_transfer",
    notes: "November rent and utilities settled",
  },
  {
    invoice_id: "33333333-3333-4333-8333-000000000101",
    payment_date: "2026-11-30",
    amount_paid: 150.0,
    method: "bank_transfer",
    notes: "First installment",
  },
  {
    invoice_id: "33333333-3333-4333-8333-000000000101",
    payment_date: "2026-12-04",
    amount_paid: 100.0,
    method: "cash",
    notes: "Second partial installment",
  },
  {
    invoice_id: "33333333-3333-4333-8333-000000000102",
    payment_date: "2026-12-02",
    amount_paid: 475.0,
    method: "bank_transfer",
    notes: "Rent + water/electric",
  },
  {
    invoice_id: "33333333-3333-4333-8333-000000000104",
    payment_date: "2026-12-07",
    amount_paid: 500.0,
    method: "bank_transfer",
    notes: "Paid during holdover period",
  },
  {
    invoice_id: "33333333-3333-4333-8333-000000000105",
    payment_date: "2026-12-05",
    amount_paid: 200.0,
    method: "cash",
    notes: "Installment 1",
  },
  {
    invoice_id: "33333333-3333-4333-8333-000000000105",
    payment_date: "2026-12-07",
    amount_paid: 100.0,
    method: "bank_transfer",
    notes: "Installment 2",
  },
  {
    invoice_id: "33333333-3333-4333-8333-000000000107",
    payment_date: "2026-12-06",
    amount_paid: 550.0,
    method: "bank_transfer",
    notes: "Paid in full",
  },
  {
    invoice_id: "33333333-3333-4333-8333-000000000108",
    payment_date: "2026-12-03",
    amount_paid: 300.0,
    method: "bank_transfer",
    notes: "First half",
  },
  {
    invoice_id: "33333333-3333-4333-8333-000000000108",
    payment_date: "2026-12-06",
    amount_paid: 255.0,
    method: "cash",
    notes: "Final balance",
  },
  {
    invoice_id: "33333333-3333-4333-8333-000000000109",
    payment_date: "2026-12-05",
    amount_paid: 590.0,
    method: "bank_transfer",
    notes: "Paid early",
  },
  {
    invoice_id: "33333333-3333-4333-8333-000000000110",
    payment_date: "2026-12-07",
    amount_paid: 300.0,
    method: "cash",
    notes: "Partial rent payment",
  },
  {
    invoice_id: "33333333-3333-4333-8333-000000000111",
    payment_date: "2026-12-06",
    amount_paid: 620.0,
    method: "bank_transfer",
    notes: "Monthly rent + utilities",
  },
  {
    invoice_id: "33333333-3333-4333-8333-000000000112",
    payment_date: "2026-12-05",
    amount_paid: 650.0,
    method: "bank_transfer",
    notes: "Settled in full",
  },
];

function assertNoError(step, error) {
  if (error) {
    console.error(`Failed at ${step}:`, error.message);
    process.exit(1);
  }
}

async function resolveSeedUserId() {
  const configured = cleanEnvValue(process.env.SEED_USER_ID);
  if (configured) return configured;

  const { data, error } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1,
  });
  if (error) {
    console.error("Failed to list Supabase Auth users:", error.message);
    process.exit(1);
  }
  const firstUser = data?.users?.[0];
  if (!firstUser?.id) {
    console.error(
      "No users found in Supabase Auth. Create/register a user first (or set SEED_USER_ID in .env.local)."
    );
    process.exit(1);
  }
  return firstUser.id;
}

async function seed() {
  const userId = await resolveSeedUserId();
  console.log(`Seeding multi-tenant data for user_id: ${userId}`);

  console.log("Clearing existing data for this user in dependency order...");
  assertNoError(
    "clear payments",
    (await supabase.from("payments").delete().eq("user_id", userId)).error
  );
  assertNoError(
    "clear invoices",
    (await supabase.from("invoices").delete().eq("user_id", userId)).error
  );
  assertNoError(
    "clear contracts",
    (await supabase.from("contracts").delete().eq("user_id", userId)).error
  );
  assertNoError(
    "clear tenants",
    (await supabase.from("tenants").delete().eq("user_id", userId)).error
  );
  assertNoError(
    "clear rooms",
    (await supabase.from("rooms").delete().eq("user_id", userId)).error
  );

  console.log("STEP 1: Inserting 14 rooms...");
  const { data: insertedRooms, error: roomsErr } = await supabase
    .from("rooms")
    .insert(ROOMS.map((r) => ({ ...r, user_id: userId })))
    .select("id, room_number");
  assertNoError("insert rooms", roomsErr);

  const roomIdByNumber = new Map(
    (insertedRooms ?? []).map((r) => [String(r.room_number), r.id])
  );

  console.log("STEP 2: Inserting 12 tenants...");
  assertNoError(
    "insert tenants",
    (
      await supabase
        .from("tenants")
        .insert(TENANTS.map((t) => ({ ...t, user_id: userId })))
    ).error
  );

  console.log("STEP 3: Inserting 12 active contracts...");
  const contractRows = CONTRACTS_BY_ROOM.map(({ room_number, ...rest }) => {
    const room_id = roomIdByNumber.get(room_number);
    if (!room_id) {
      console.error(`Could not resolve room_id for room ${room_number}`);
      process.exit(1);
    }
    return { ...rest, room_id, user_id: userId };
  });
  assertNoError(
    "insert contracts",
    (await supabase.from("contracts").insert(contractRows)).error
  );

  console.log("STEP 4: Inserting monthly invoices...");
  assertNoError(
    "insert invoices",
    (
      await supabase
        .from("invoices")
        .insert(INVOICES.map((inv) => ({ ...inv, user_id: userId })))
    ).error
  );

  console.log("STEP 5: Inserting full and partial payments...");
  assertNoError(
    "insert payments",
    (
      await supabase
        .from("payments")
        .insert(PAYMENTS.map((p) => ({ ...p, user_id: userId })))
    ).error
  );

  console.log(
    `Seed complete for user ${userId}: ${ROOMS.length} rooms, ${TENANTS.length} tenants, ${contractRows.length} contracts, ${INVOICES.length} invoices, ${PAYMENTS.length} payments.`
  );
}

seed().catch((err) => {
  console.error("Unexpected error while seeding:", err);
  process.exit(1);
});
