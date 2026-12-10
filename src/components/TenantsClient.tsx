"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Edit3,
  Eye,
  Lock,
  Plus,
  Search,
  Upload,
  X,
} from "lucide-react";
import { saveTenantAction } from "@/app/actions";
import {
  RowActionMenu,
  type RowActionItem,
} from "@/components/RowActionMenu";
import type { IdType, TenantDirectoryItem } from "@/types/database";

interface TenantsClientProps {
  initialTenants: TenantDirectoryItem[];
  isDemoMode: boolean;
}

export function TenantsClient({
  initialTenants,
  isDemoMode,
}: TenantsClientProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);

  // Add / Edit Tenant Modal State
  const [editingTenant, setEditingTenant] = useState<
    TenantDirectoryItem | "new" | null
  >(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [idType, setIdType] = useState<IdType>("passport");
  const [idNumber, setIdNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [existingDocPath, setExistingDocPath] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Secure ID Viewer Modal State
  const [viewerState, setViewerState] = useState<{
    tenantName: string;
    idLabel: string;
    signedUrl: string;
    isPdf: boolean;
    expiresInSeconds: number;
  } | null>(null);
  const [viewerLoadingId, setViewerLoadingId] = useState<string | null>(null);
  const [viewerError, setViewerError] = useState<string | null>(null);

  const filteredTenants = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return initialTenants;
    return initialTenants.filter((t) => {
      const nameMatch = t.full_name.toLowerCase().includes(q);
      const idMatch = t.id_number.toLowerCase().includes(q);
      const roomMatch = t.currentRoom?.room_number.toLowerCase().includes(q);
      const phoneMatch = t.phone.toLowerCase().includes(q);
      return nameMatch || idMatch || Boolean(roomMatch) || phoneMatch;
    });
  }, [initialTenants, query]);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  }

  function openNewTenantModal() {
    setEditingTenant("new");
    setFullName("");
    setPhone("");
    setIdType("passport");
    setIdNumber("");
    setNotes("");
    setSelectedFile(null);
    setExistingDocPath(null);
    setFormError(null);
  }

  function openEditTenantModal(tenant: TenantDirectoryItem) {
    setEditingTenant(tenant);
    setFullName(tenant.full_name);
    setPhone(tenant.phone);
    setIdType(tenant.id_type);
    setIdNumber(tenant.id_number);
    setNotes(tenant.notes ?? "");
    setSelectedFile(null);
    setExistingDocPath(tenant.id_document_path);
    setFormError(null);
  }

  async function handleSaveTenant(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);

    try {
      let uploadedPath: string | null | undefined = undefined;

      if (selectedFile) {
        const formData = new FormData();
        formData.append("file", selectedFile);
        if (editingTenant && editingTenant !== "new") {
          formData.append("tenantId", editingTenant.id);
        }

        const uploadRes = await fetch("/api/tenants/upload-id", {
          method: "POST",
          body: formData,
        });

        const uploadJson = (await uploadRes.json()) as {
          path?: string;
          error?: string;
        };

        if (!uploadRes.ok || !uploadJson.path) {
          setFormError(uploadJson.error ?? "Failed to upload ID document.");
          setSaving(false);
          return;
        }
        uploadedPath = uploadJson.path;
      }

      const res = await saveTenantAction({
        id:
          editingTenant && editingTenant !== "new"
            ? editingTenant.id
            : undefined,
        fullName,
        phone,
        idType,
        idNumber,
        notes,
        idDocumentPath: uploadedPath,
      });

      if (!res.ok) {
        setFormError(res.error ?? "Unable to save tenant.");
        setSaving(false);
        return;
      }

      const wasNew = editingTenant === "new";
      setEditingTenant(null);
      setSaving(false);
      notify(wasNew ? "Tenant added to directory." : "Tenant details updated.");
      router.refresh();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Unexpected error saving tenant."
      );
      setSaving(false);
    }
  }

  async function handleViewId(tenant: TenantDirectoryItem) {
    setViewerError(null);
    setViewerLoadingId(tenant.id);

    try {
      const res = await fetch(`/api/tenants/${tenant.id}/signed-url`, {
        method: "POST",
      });
      const json = (await res.json()) as {
        signedUrl?: string;
        isPdf?: boolean;
        expiresInSeconds?: number;
        error?: string;
      };

      if (!res.ok || !json.signedUrl) {
        setViewerError(json.error ?? "Could not generate secure ID link.");
        setViewerLoadingId(null);
        return;
      }

      setViewerState({
        tenantName: tenant.full_name,
        idLabel: `${
          tenant.id_type === "passport" ? "Passport" : "National ID"
        } · ${tenant.id_number}`,
        signedUrl: json.signedUrl,
        isPdf: Boolean(json.isPdf),
        expiresInSeconds: json.expiresInSeconds ?? 60,
      });
    } catch (err) {
      setViewerError(
        err instanceof Error ? err.message : "Failed to load ID document."
      );
    } finally {
      setViewerLoadingId(null);
    }
  }

  const docsOnFileCount = initialTenants.filter(
    (t) => Boolean(t.id_document_path)
  ).length;

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Clean Page Header: Title + Short Subtitle Left, Single Primary CTA Right */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Tenants
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Resident contact directory and private Passport / National ID vault.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewTenantModal}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Add Tenant
        </button>
      </div>

      {/* Feedback banners */}
      {toast && (
        <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          {toast}
        </div>
      )}

      {viewerError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{viewerError}</span>
          </div>
          <button
            type="button"
            onClick={() => setViewerError(null)}
            className="text-red-600 hover:text-red-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Unified Low-Emphasis Horizontal Toolbar */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, room #, or ID number..."
            className="block w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
          />
        </div>

        <p className="text-xs text-slate-400 tabular-nums">
          {filteredTenants.length} of {initialTenants.length} tenants ·{" "}
          {docsOnFileCount} IDs on file
        </p>
      </div>

      {/* Clean Directory Table */}
      <div className="rounded-2xl border border-slate-200 bg-white">
        {filteredTenants.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            No tenants match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Tenant</th>
                  <th className="px-5 py-3.5">Room</th>
                  <th className="px-5 py-3.5">ID / Passport</th>
                  <th className="px-5 py-3.5">ID Vault</th>
                  <th className="px-5 py-3.5 text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTenants.map((tenant) => {
                  const rowActions: RowActionItem[] = [
                    {
                      label: "Edit Tenant",
                      icon: <Edit3 className="h-3.5 w-3.5 text-slate-400" />,
                      onClick: () => openEditTenantModal(tenant),
                    },
                    ...(tenant.id_document_path
                      ? [
                          {
                            label:
                              viewerLoadingId === tenant.id
                                ? "Opening ID..."
                                : "View ID Scan (60s)",
                            icon: (
                              <Eye className="h-3.5 w-3.5 text-slate-400" />
                            ),
                            disabled: viewerLoadingId === tenant.id,
                            onClick: () => handleViewId(tenant),
                          },
                        ]
                      : []),
                    ...(tenant.currentRoom
                      ? [
                          {
                            label: `Open Room ${tenant.currentRoom.room_number}`,
                            icon: (
                              <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
                            ),
                            href: `/rooms/${tenant.currentRoom.id}`,
                          },
                        ]
                      : []),
                  ];

                  return (
                    <tr
                      key={tenant.id}
                      className="transition hover:bg-slate-50/60"
                    >
                      <td className="px-5 py-4">
                        <p className="font-medium text-slate-900">
                          {tenant.full_name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {tenant.phone || "No phone on file"}
                        </p>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        {tenant.currentRoom ? (
                          <Link
                            href={`/rooms/${tenant.currentRoom.id}`}
                            className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-100"
                          >
                            Room {tenant.currentRoom.room_number}
                          </Link>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Unassigned
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <p className="font-mono text-xs text-slate-800">
                          {tenant.id_number}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {tenant.id_type === "passport"
                            ? "Passport"
                            : "National ID"}
                        </p>
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        {tenant.id_document_path ? (
                          <button
                            type="button"
                            disabled={viewerLoadingId === tenant.id}
                            onClick={() => handleViewId(tenant)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                          >
                            <Eye className="h-3.5 w-3.5 text-slate-400" />
                            {viewerLoadingId === tenant.id
                              ? "Opening..."
                              : "View ID"}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <RowActionMenu
                          label={`Actions for ${tenant.full_name}`}
                          items={rowActions}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Tenant Modal */}
      {editingTenant && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingTenant === "new" ? "Add New Tenant" : "Edit Tenant"}
                </h2>
                <p className="text-xs text-slate-500">
                  Contact details and private Passport / National ID upload.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTenant(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTenant} className="space-y-4 px-6 py-5">
              {formError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Somchai Prasert"
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+66 81-234-5678"
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    ID Document Type
                  </label>
                  <select
                    value={idType}
                    onChange={(e) => setIdType(e.target.value as IdType)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="passport">Passport</option>
                    <option value="national_id">National ID</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Passport / National ID Number
                </label>
                <input
                  type="text"
                  required
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                  placeholder="e.g. PA8839201"
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              {/* Private Storage File Upload */}
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  ID / Passport Scan (Image or PDF — Private Bucket)
                </label>
                <label className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-center transition hover:border-slate-400 hover:bg-slate-100/70">
                  <Upload className="h-5 w-5 text-slate-500" />
                  <span className="mt-1.5 text-xs font-semibold text-slate-700">
                    {selectedFile
                      ? selectedFile.name
                      : existingDocPath
                        ? "Replace existing scan on file"
                        : "Click to upload JPG, PNG, WebP, or PDF (max 10 MB)"}
                  </span>
                  {existingDocPath && !selectedFile && (
                    <span className="mt-0.5 text-[11px] text-emerald-700">
                      Current file stored securely in tenant-ids
                    </span>
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) =>
                      setSelectedFile(e.target.files?.[0] ?? null)
                    }
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Payment habits, parking slot, emergency contact..."
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTenant(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save Tenant"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Secure 60-Second Signed URL ID Viewer Modal */}
      {viewerState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-emerald-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    {viewerState.tenantName}
                  </h3>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {viewerState.idLabel} · Temporary signed link expires in{" "}
                  {viewerState.expiresInSeconds}s
                  {isDemoMode ? " (Demo Preview)" : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewerState(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 p-4">
              {viewerState.isPdf ? (
                <iframe
                  src={viewerState.signedUrl}
                  title={`ID Document for ${viewerState.tenantName}`}
                  className="h-[65vh] w-full rounded-xl border border-slate-200 bg-white"
                />
              ) : (
                <img
                  src={viewerState.signedUrl}
                  alt={`ID scan for ${viewerState.tenantName}`}
                  className="mx-auto max-h-[65vh] rounded-xl border border-slate-200 bg-white object-contain shadow-sm"
                />
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 bg-white px-5 py-3 text-xs text-slate-500">
              <span>Private bucket: tenant-ids</span>
              <button
                type="button"
                onClick={() => setViewerState(null)}
                className="rounded-lg bg-slate-900 px-3.5 py-1.5 font-semibold text-white hover:bg-slate-800"
              >
                Close Viewer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
