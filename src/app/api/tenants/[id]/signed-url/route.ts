import { NextResponse } from "next/server";
import { getDemoStore } from "@/lib/demo-store";
import { isDemoModeEnabled } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const SIGNED_URL_EXPIRY_SECONDS = 60;

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  if (isDemoModeEnabled()) {
    const store = getDemoStore();
    const tenant = store.tenants.find((t) => t.id === id);
    if (!tenant || !tenant.id_document_path) {
      return NextResponse.json(
        { error: "No ID document uploaded for this tenant." },
        { status: 404 }
      );
    }

    const safeName = tenant.full_name.replace(/[<>&"']/g, "");
    const safeId = tenant.id_number.replace(/[<>&"']/g, "");
    const safeType =
      tenant.id_type === "passport" ? "PASSPORT" : "NATIONAL ID CARD";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="680" height="420" viewBox="0 0 680 420">
      <rect width="680" height="420" rx="20" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
      <rect x="0" y="0" width="680" height="68" rx="20" fill="#0f172a"/>
      <text x="32" y="42" fill="#ffffff" font-family="system-ui,sans-serif" font-size="18" font-weight="700">${safeType} — PRIVATE VAULT PREVIEW</text>
      <rect x="36" y="102" width="140" height="175" rx="12" fill="#e2e8f0"/>
      <circle cx="106" cy="165" r="32" fill="#94a3b8"/>
      <path d="M58 255 C58 220 154 220 154 255 Z" fill="#94a3b8"/>
      <text x="208" y="132" fill="#64748b" font-family="system-ui,sans-serif" font-size="12" font-weight="600">FULL NAME</text>
      <text x="208" y="160" fill="#0f172a" font-family="system-ui,sans-serif" font-size="24" font-weight="700">${safeName}</text>
      <text x="208" y="210" fill="#64748b" font-family="system-ui,sans-serif" font-size="12" font-weight="600">DOCUMENT NUMBER</text>
      <text x="208" y="238" fill="#0f172a" font-family="monospace" font-size="20" font-weight="700">${safeId}</text>
      <text x="208" y="286" fill="#059669" font-family="system-ui,sans-serif" font-size="13" font-weight="600">Stored in private bucket: tenant-ids (60s signed URL)</text>
      <text x="36" y="382" fill="#94a3b8" font-family="monospace" font-size="12">DEMO PLACEHOLDER — REAL SUPABASE SIGNED URLs LOAD ACTUAL SCANS</text>
    </svg>`;

    const signedUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      svg
    )}`;

    return NextResponse.json({
      signedUrl,
      isPdf: false,
      expiresInSeconds: SIGNED_URL_EXPIRY_SECONDS,
    });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: tenant, error: tenantError } = await supabase
    .from("tenants")
    .select("id_document_path")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (tenantError) {
    return NextResponse.json({ error: tenantError.message }, { status: 500 });
  }

  if (!tenant?.id_document_path) {
    return NextResponse.json(
      { error: "No ID document uploaded for this tenant." },
      { status: 404 }
    );
  }

  const { data, error } = await supabase.storage
    .from("tenant-ids")
    .createSignedUrl(tenant.id_document_path, SIGNED_URL_EXPIRY_SECONDS);

  if (error || !data?.signedUrl) {
    return NextResponse.json(
      { error: error?.message ?? "Failed to create signed URL." },
      { status: 500 }
    );
  }

  const isPdf = tenant.id_document_path.toLowerCase().endsWith(".pdf");

  return NextResponse.json({
    signedUrl: data.signedUrl,
    isPdf,
    expiresInSeconds: SIGNED_URL_EXPIRY_SECONDS,
  });
}
