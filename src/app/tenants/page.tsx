import { AppShell } from "@/components/AppShell";
import { TenantsClient } from "@/components/TenantsClient";
import { getTenantDirectory } from "@/lib/data";
import { getWorkspaceName } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function TenantsPage() {
  const [{ tenants, isDemoMode }, workspaceName] = await Promise.all([
    getTenantDirectory(),
    getWorkspaceName(),
  ]);

  return (
    <AppShell isDemoMode={isDemoMode} workspaceName={workspaceName}>
      <TenantsClient initialTenants={tenants} isDemoMode={isDemoMode} />
    </AppShell>
  );
}
