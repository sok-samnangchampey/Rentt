import { NextResponse } from "next/server";
import { isDemoModeEnabled } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const tenantId = String(formData.get("tenantId") || "new").replace(
      /[^a-zA-Z0-9_-]/g,
      ""
    );

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No file provided." },
        { status: 400 }
      );
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Unsupported file type. Upload JPG, PNG, WebP, or PDF." },
        { status: 400 }
      );
    }

    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { error: "File exceeds the 10 MB limit." },
        { status: 400 }
      );
    }

    const safeExt =
      file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") ||
      (file.type === "application/pdf" ? "pdf" : "jpg");

    if (isDemoModeEnabled()) {
      const demoPath = `demo/${tenantId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${safeExt}`;
      return NextResponse.json({ path: demoPath });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Scope private storage objects under the authenticated user's folder for Storage RLS
    const storagePath = `${user.id}/${tenantId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${safeExt}`;

    const buffer = Buffer.from(await file.arrayBuffer());
    const { error } = await supabase.storage
      .from("tenant-ids")
      .upload(storagePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ path: storagePath });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Upload failed.",
      },
      { status: 500 }
    );
  }
}
