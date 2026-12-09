import { cookies } from "next/headers";
import type { StatusOverride } from "@/types/database";

const COOKIE_NAME = "unit14_status_overrides";
const VALID_OVERRIDES = new Set<StatusOverride>(["paid", "overdue", "partial"]);

export async function getStatusOverrides(): Promise<
  Record<number, StatusOverride>
> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(COOKIE_NAME)?.value;
    if (!raw) return {};

    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const result: Record<number, StatusOverride> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const roomId = Number(k);
      if (
        Number.isInteger(roomId) &&
        typeof v === "string" &&
        VALID_OVERRIDES.has(v as StatusOverride)
      ) {
        result[roomId] = v as StatusOverride;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export async function setRoomStatusOverride(
  roomId: number,
  override: StatusOverride
): Promise<void> {
  const cookieStore = await cookies();
  const current = await getStatusOverrides();

  if (override === "auto" || !VALID_OVERRIDES.has(override)) {
    delete current[roomId];
  } else {
    current[roomId] = override;
  }

  cookieStore.set(COOKIE_NAME, JSON.stringify(current), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365, // 1 year
  });
}
