import { AppShell } from "@/components/AppShell";
import { DashboardClient } from "@/components/DashboardClient";
import { getDashboardData } from "@/lib/data";
import { getWorkspaceName } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [data, workspaceName] = await Promise.all([
    getDashboardData(),
    getWorkspaceName(),
  ]);

  return (
    <AppShell isDemoMode={data.isDemoMode} workspaceName={workspaceName}>
      <DashboardClient initialData={data} workspaceName={workspaceName} />
    </AppShell>
  );
}
