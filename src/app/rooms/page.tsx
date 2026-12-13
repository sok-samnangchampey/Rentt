import { AppShell } from "@/components/AppShell";
import { DashboardClient } from "@/components/DashboardClient";
import { QueryErrorState } from "@/components/QueryErrorState";
import { getDashboardData } from "@/lib/data";
import { getUserWorkspaceContext } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function RoomsPage() {
  const { workspaceName, isDemoAccount, userEmail, contactPhone } =
    await getUserWorkspaceContext();

  try {
    const data = await getDashboardData();
    return (
      <AppShell
        isDemoMode={data.isDemoMode}
        isDemoAccount={isDemoAccount}
        workspaceName={workspaceName}
        userEmail={userEmail}
        contactPhone={contactPhone}
      >
        <DashboardClient
          initialData={data}
          workspaceName={workspaceName}
          view="rooms"
        />
      </AppShell>
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to load rooms from Supabase.";
    return (
      <AppShell
        isDemoAccount={isDemoAccount}
        workspaceName={workspaceName}
        userEmail={userEmail}
        contactPhone={contactPhone}
      >
        <QueryErrorState title="Unable to load rooms" message={message} />
      </AppShell>
    );
  }
}
