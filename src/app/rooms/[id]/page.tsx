import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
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

  const [data, { workspaceName, isDemoAccount }] = await Promise.all([
    getRoomDetailData(roomId),
    getUserWorkspaceContext(),
  ]);

  if (!data) {
    notFound();
  }

  return (
    <AppShell
      isDemoMode={data.isDemoMode}
      isDemoAccount={isDemoAccount}
      workspaceName={workspaceName}
    >
      <RoomDetailClient data={data} />
    </AppShell>
  );
}
