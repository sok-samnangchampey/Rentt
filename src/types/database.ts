export type RoomStatus = "occupied" | "vacant" | "maintenance";
export type IdType = "passport" | "national_id";
export type PaymentMethod = "cash" | "bank_transfer" | "other";
export type PaymentStatus = "paid" | "overdue" | "partial" | "unpaid";
export type StatusOverride = "auto" | "paid" | "overdue" | "partial";
export type ContractHealthStatus = "active" | "expiring" | "holdover" | "none";
export type CardUrgency = "red" | "amber" | "green" | "gray";

export interface Room {
  id: number;
  room_number: string;
  base_rent: number;
  status: RoomStatus;
}

export interface Tenant {
  id: string;
  full_name: string;
  phone: string;
  id_type: IdType;
  id_number: string;
  id_document_path: string | null;
  notes: string | null;
  created_at: string;
}

export interface Contract {
  id: string;
  room_id: number;
  tenant_id: string;
  start_date: string;
  duration_months: 6 | 12;
  end_date: string;
  monthly_due_day: number;
  monthly_rent: number;
  deposit_amount: number;
  is_active: boolean;
  created_at: string;
}

export interface InvoiceBalance {
  invoice_id: string;
  contract_id: string;
  billing_month: string;
  due_date: string;
  rent_amount: number;
  extra_fees: number;
  total_due: number;
  total_paid: number;
  balance_due: number;
  payment_status: PaymentStatus;
  created_at: string;
}

export interface Payment {
  id: string;
  invoice_id: string;
  payment_date: string;
  amount_paid: number;
  method: PaymentMethod;
  notes: string | null;
  created_at: string;
}

export interface InvoiceWithPayments extends InvoiceBalance {
  payments: Payment[];
}

export interface ContractWithTenant extends Contract {
  tenant: Tenant;
}

export interface DashboardRoomCard {
  room: Room;
  contract: Contract | null;
  tenant: Tenant | null;
  currentInvoice: InvoiceBalance | null;
  invoices: InvoiceWithPayments[];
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
}

export interface DashboardKPIs {
  expectedThisMonth: number;
  collectedThisMonth: number;
  totalOverdue: number;
  contractsNeedingAction: number;
}

export interface DashboardData {
  rooms: DashboardRoomCard[];
  kpis: DashboardKPIs;
  isDemoMode: boolean;
}

export interface RoomDetailData {
  room: Room;
  activeContract: ContractWithTenant | null;
  pastContracts: ContractWithTenant[];
  invoices: InvoiceWithPayments[];
  allTenants: Tenant[];
  isDemoMode: boolean;
}

export interface TenantDirectoryItem extends Tenant {
  currentRoom: {
    id: number;
    room_number: string;
  } | null;
}
