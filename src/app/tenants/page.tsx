import { AppShell } from "@/components/AppShell";
import { TenantsClient } from "@/components/TenantsClient";
import { getTenantDirectory } from "@/lib/data";
import { getUserWorkspaceContext } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function TenantsPage() {
  const [{ tenants, isDemoMode }, { workspaceName, isDemoAccount }] =
    await Promise.all([getTenantDirectory(), getUserWorkspaceContext()]);

  return (
    <AppShell
      isDemoMode={isDemoMode}
      isDemoAccount={isDemoAccount}
      workspaceName={workspaceName}
    >
      <TenantsClient initialTenants={tenants} isDemoMode={isDemoMode} />
    </AppShell>
  );
}
