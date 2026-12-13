import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { QueryErrorState } from "@/components/QueryErrorState";
import { RoomDetailClient } from "@/components/RoomDetailClient";
import { getRoomDetailData } from "@/lib/data";
import { getUserWorkspaceContext } from "@/lib/workspace";

export const dynamic = "force-dynamic";

interface RoomPageProps {
  params: Promise<{ id: string }>;
}

export default async function RoomDetailPage({ params }: RoomPageProps) {
  const { id } = await params;
  const roomId = Number(id);

  if (!Number.isInteger(roomId) || roomId <= 0) {
    notFound();
  }

  const { workspaceName, isDemoAccount, userEmail, contactPhone } =
    await getUserWorkspaceContext();

  let data;
  try {
    data = await getRoomDetailData(roomId);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to load this room's contract and invoice ledger.";
    return (
      <AppShell
        isDemoAccount={isDemoAccount}
        workspaceName={workspaceName}
        userEmail={userEmail}
        contactPhone={contactPhone}
      >
        <QueryErrorState
          title="Unable to load room ledger"
          message={message}
        />
      </AppShell>
    );
  }

  if (!data) {
    notFound();
  }

  return (
    <AppShell
      isDemoMode={data.isDemoMode}
      isDemoAccount={isDemoAccount}
      workspaceName={workspaceName}
      userEmail={userEmail}
      contactPhone={contactPhone}
    >
      <RoomDetailClient data={data} />
    </AppShell>
  );
}
