import { DEFAULT_WORKSPACE_NAME } from "@/lib/branding";
import { isDemoModeEnabled } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const DEMO_ACCOUNT_EMAIL = "demo@rentt.app";

export interface UserWorkspaceContext {
  workspaceName: string;
  isDemoAccount: boolean;
}

/**
 * Reads the authenticated user's custom workspace name and demo-account status
 * directly from Supabase Auth (no SQL tables or queries needed).
 */
export async function getUserWorkspaceContext(): Promise<UserWorkspaceContext> {
  if (isDemoModeEnabled()) {
    return { workspaceName: DEFAULT_WORKSPACE_NAME, isDemoAccount: false };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const raw = user?.user_metadata?.workspace_name;
    const workspaceName =
      typeof raw === "string" && raw.trim().length > 0
        ? raw.trim()
        : DEFAULT_WORKSPACE_NAME;

    const isDemoAccount =
      user?.email?.toLowerCase() === DEMO_ACCOUNT_EMAIL;

    return { workspaceName, isDemoAccount };
  } catch {
    return { workspaceName: DEFAULT_WORKSPACE_NAME, isDemoAccount: false };
  }
}

export async function getWorkspaceName(): Promise<string> {
  const { workspaceName } = await getUserWorkspaceContext();
  return workspaceName;
}
