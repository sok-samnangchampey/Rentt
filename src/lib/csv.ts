import type { DashboardRoomCard } from "@/types/database";

export function escapeCsvCell(
  value: string | number | null | undefined
): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function getRoomStatusLabel(card: DashboardRoomCard): string {
  if (card.urgency === "gray") {
    return card.room.status === "maintenance" ? "Maintenance" : "Vacant";
  }
  if (card.statusOverride === "paid") return "Paid";
  if (card.statusOverride === "overdue") return "Overdue";
  if (card.statusOverride === "partial") return "Partial";
  if (card.isOverdue) return "Overdue";
  if (card.contractStatus === "holdover") return "Holdover";
  if (card.hasPartialPayment) return "Partial";
  if (card.isDueSoon) return "Due Soon";
  if (card.contractStatus === "expiring") return "Expiring";
  return "Paid";
}

export function getReportCsvFilename(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `rentt-report-${year}-${month}.csv`;
}

export function buildRoomsCsv(cards: DashboardRoomCard[]): string {
  const headers = [
    "Room Number",
    "Tenant Name",
    "Monthly Rent",
    "Amount Collected",
    "Balance / Overdue Amount",
    "Payment Status",
    "Lease End Date",
  ];

  const rows = cards.map((card) => {
    const isOccupied = Boolean(card.contract && card.tenant);
    const monthlyRent = card.contract
      ? Number(card.contract.monthly_rent)
      : Number(card.room.base_rent);
    const amountCollected = card.currentInvoice
      ? Number(card.currentInvoice.total_paid)
      : 0;
    const balanceAmount = Number(card.remainingBalance ?? 0);
    const paymentStatus = getRoomStatusLabel(card);
    const leaseEndDate = card.contract?.end_date
      ? card.contract.end_date.slice(0, 10)
      : "";

    return [
      card.room.room_number,
      isOccupied ? card.tenant!.full_name : "Vacant",
      monthlyRent.toFixed(2),
      amountCollected.toFixed(2),
      balanceAmount.toFixed(2),
      paymentStatus,
      leaseEndDate,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  // Include UTF-8 BOM so Excel displays international tenant names cleanly
  return `\uFEFF${[headers.map(escapeCsvCell).join(","), ...rows].join("\r\n")}`;
}
