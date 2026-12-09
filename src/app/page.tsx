import { AppShell } from "@/components/AppShell";
import { DashboardClient } from "@/components/DashboardClient";
import { getDashboardData } from "@/lib/data";
import { getUserWorkspaceContext } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [data, { workspaceName, isDemoAccount }] = await Promise.all([
    getDashboardData(),
    getUserWorkspaceContext(),
  ]);

  return (
    <AppShell
      isDemoMode={data.isDemoMode}
      isDemoAccount={isDemoAccount}
      workspaceName={workspaceName}
    >
      <DashboardClient initialData={data} workspaceName={workspaceName} />
    </AppShell>
  );
}
