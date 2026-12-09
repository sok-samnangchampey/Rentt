import { DEFAULT_WORKSPACE_NAME } from "@/lib/branding";
import { isDemoModeEnabled } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

/**
 * Reads the authenticated user's custom workspace name from Supabase Auth
 * user_metadata.workspace_name (no SQL tables or queries needed).
 */
export async function getWorkspaceName(): Promise<string> {
  if (isDemoModeEnabled()) {
    return DEFAULT_WORKSPACE_NAME;
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const raw = user?.user_metadata?.workspace_name;
    if (typeof raw === "string" && raw.trim().length > 0) {
      return raw.trim();
    }
  } catch {
    // Fall back to default workspace name cleanly
  }

  return DEFAULT_WORKSPACE_NAME;
}
