import { AppShell } from "@/components/AppShell";
import { QueryErrorState } from "@/components/QueryErrorState";
import { TenantsClient } from "@/components/TenantsClient";
import { getTenantDirectory } from "@/lib/data";
import { getUserWorkspaceContext } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function TenantsPage() {
  const { workspaceName, isDemoAccount, userEmail, contactPhone } =
    await getUserWorkspaceContext();

  try {
    const { tenants, isDemoMode } = await getTenantDirectory();
    return (
      <AppShell
        isDemoMode={isDemoMode}
        isDemoAccount={isDemoAccount}
        workspaceName={workspaceName}
        userEmail={userEmail}
        contactPhone={contactPhone}
      >
        <TenantsClient initialTenants={tenants} isDemoMode={isDemoMode} />
      </AppShell>
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to load your tenant directory from Supabase.";
    return (
      <AppShell
        isDemoAccount={isDemoAccount}
        workspaceName={workspaceName}
        userEmail={userEmail}
        contactPhone={contactPhone}
      >
        <QueryErrorState
          title="Unable to load tenant directory"
          message={message}
        />
      </AppShell>
    );
  }
}
