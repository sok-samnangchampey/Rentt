import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { RoomDetailClient } from "@/components/RoomDetailClient";
import { getRoomDetailData } from "@/lib/data";
import { getWorkspaceName } from "@/lib/workspace";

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

  const [data, workspaceName] = await Promise.all([
    getRoomDetailData(roomId),
    getWorkspaceName(),
  ]);

  if (!data) {
    notFound();
  }

  return (
    <AppShell isDemoMode={data.isDemoMode} workspaceName={workspaceName}>
      <RoomDetailClient data={data} />
    </AppShell>
  );
}
