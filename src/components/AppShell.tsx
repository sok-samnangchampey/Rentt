"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  DoorClosed,
  Info,
  LayoutGrid,
  LogOut,
  Pencil,
  Plus,
  ShieldCheck,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  createRoomAction,
  saveTenantAction,
  signOutAction,
} from "@/app/actions";
import { APP_NAME, DEFAULT_WORKSPACE_NAME } from "@/lib/branding";
import { createClient } from "@/lib/supabase/client";
import type { IdType, RoomStatus } from "@/types/database";

interface AppShellProps {
  children: React.ReactNode;
  isDemoMode?: boolean;
  isDemoAccount?: boolean;
  workspaceName?: string;
}

export function AppShell({
  children,
  isDemoMode = false,
  isDemoAccount = false,
  workspaceName = DEFAULT_WORKSPACE_NAME,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [displayWorkspaceName, setDisplayWorkspaceName] =
    useState(workspaceName);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameDraft, setRenameDraft] = useState(workspaceName);
  const [renameSaving, setRenameSaving] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayWorkspaceName(workspaceName);
  }, [workspaceName]);

  const [showNewRoomModal, setShowNewRoomModal] = useState(false);
  const [showAddTenantModal, setShowAddTenantModal] = useState(false);
  const [navToast, setNavToast] = useState<string | null>(null);

  // New Room form state
  const [roomNumber, setRoomNumber] = useState("");
  const [baseRent, setBaseRent] = useState("500");
  const [roomStatus, setRoomStatus] = useState<RoomStatus>("vacant");
  const [roomSaving, setRoomSaving] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);

  // Quick Add Tenant form state
  const [tenantName, setTenantName] = useState("");
  const [tenantPhone, setTenantPhone] = useState("");
  const [tenantIdType, setTenantIdType] = useState<IdType>("passport");
  const [tenantIdNumber, setTenantIdNumber] = useState("");
  const [tenantNotes, setTenantNotes] = useState("");
  const [tenantFile, setTenantFile] = useState<File | null>(null);
  const [tenantSaving, setTenantSaving] = useState(false);
  const [tenantError, setTenantError] = useState<string | null>(null);

  const navItems = [
    { href: "/", label: "Rooms", icon: LayoutGrid, exact: true },
    { href: "/tenants", label: "Tenants & IDs", icon: Users, exact: false },
  ];

  function showToast(msg: string) {
    setNavToast(msg);
    setTimeout(() => setNavToast(null), 4000);
  }

  function openRenameWorkspace() {
    setRenameDraft(displayWorkspaceName);
    setRenameError(null);
    setShowRenameModal(true);
  }

  async function handleSaveWorkspaceName(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenameError("Workspace name cannot be empty.");
      return;
    }

    setRenameError(null);
    setRenameSaving(true);
    try {
      if (!isDemoMode) {
        const supabase = createClient();
        const { error } = await supabase.auth.updateUser({
          data: { workspace_name: trimmed },
        });
        if (error) {
          setRenameError(error.message);
          setRenameSaving(false);
          return;
        }
      }

      setDisplayWorkspaceName(trimmed);
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("workspace-name-updated", { detail: trimmed })
        );
      }
      setRenameSaving(false);
      setShowRenameModal(false);
      showToast(`Workspace renamed to "${trimmed}".`);
      router.refresh();
    } catch (err) {
      setRenameError(
        err instanceof Error
          ? err.message
          : "Unable to update workspace name."
      );
      setRenameSaving(false);
    }
  }

  function openNewRoom() {
    setRoomNumber("");
    setBaseRent("500");
    setRoomStatus("vacant");
    setRoomError(null);
    setShowNewRoomModal(true);
  }

  function openAddTenant() {
    setTenantName("");
    setTenantPhone("");
    setTenantIdType("passport");
    setTenantIdNumber("");
    setTenantNotes("");
    setTenantFile(null);
    setTenantError(null);
    setShowAddTenantModal(true);
  }

  async function handleCreateRoom(e: React.FormEvent) {
    e.preventDefault();
    setRoomError(null);
    setRoomSaving(true);

    const res = await createRoomAction({
      roomNumber,
      baseRent: Number(baseRent),
      status: roomStatus,
    });
    setRoomSaving(false);

    if (!res.ok) {
      setRoomError(res.error ?? "Unable to create room.");
      return;
    }

    const createdNum = roomNumber.trim();
    setShowNewRoomModal(false);
    showToast(`Added Room ${createdNum}.`);
    router.refresh();
  }

  async function handleAddTenant(e: React.FormEvent) {
    e.preventDefault();
    setTenantError(null);
    setTenantSaving(true);

    try {
      let uploadedPath: string | null | undefined = undefined;
      if (tenantFile) {
        const fd = new FormData();
        fd.append("file", tenantFile);
        const uploadRes = await fetch("/api/tenants/upload-id", {
          method: "POST",
          body: fd,
        });
        const uploadJson = (await uploadRes.json()) as {
          path?: string;
          error?: string;
        };
        if (!uploadRes.ok || !uploadJson.path) {
          setTenantError(uploadJson.error ?? "Failed to upload ID scan.");
          setTenantSaving(false);
          return;
        }
        uploadedPath = uploadJson.path;
      }

      const res = await saveTenantAction({
        fullName: tenantName,
        phone: tenantPhone,
        idType: tenantIdType,
        idNumber: tenantIdNumber,
        notes: tenantNotes,
        idDocumentPath: uploadedPath,
      });

      if (!res.ok) {
        setTenantError(res.error ?? "Unable to add tenant.");
        setTenantSaving(false);
        return;
      }

      const createdName = tenantName.trim();
      setTenantSaving(false);
      setShowAddTenantModal(false);
      showToast(`Added tenant ${createdName}.`);
      router.refresh();
    } catch (err) {
      setTenantError(
        err instanceof Error ? err.message : "Unexpected error adding tenant."
      );
      setTenantSaving(false);
    }
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        {/* Primary Row: Brand + Desktop Nav + Desktop Actions + Sign Out */}
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 md:h-16 lg:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-3 md:flex-initial md:gap-5">
            <div className="flex min-w-0 items-center gap-1.5">
              <Link href="/" className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
                  <Building2 className="h-5 w-5" />
                </div>
                <div className="min-w-0 leading-tight">
                  <span className="block max-w-[160px] truncate text-sm font-bold tracking-tight text-slate-900 sm:max-w-[220px]">
                    {displayWorkspaceName}
                  </span>
                  <span className="block text-[11px] font-medium text-slate-500">
                    {APP_NAME}
                  </span>
                </div>
              </Link>
              <button
                type="button"
                onClick={openRenameWorkspace}
                title="Rename workspace"
                aria-label="Rename workspace"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Desktop Navigation */}
            <nav className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const isActive = item.exact
                  ? pathname === item.href || pathname.startsWith("/rooms/")
                  : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition whitespace-nowrap ${
                      isActive
                        ? "bg-slate-900 text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Desktop Quick Actions */}
            <button
              type="button"
              onClick={openNewRoom}
              className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 md:inline-flex whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 text-slate-600" />
              <span>New Room</span>
            </button>

            <button
              type="button"
              onClick={openAddTenant}
              className="hidden items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 md:inline-flex whitespace-nowrap"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add Tenant</span>
            </button>

            {isDemoMode && (
              <span className="hidden items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 lg:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
                Demo
              </span>
            )}

            <form action={signOutAction}>
              <button
                type="submit"
                title="Sign Out"
                aria-label="Sign Out"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </form>
          </div>
        </div>

        {/* Mobile Second Row (375px+): Nav + Quick Actions wrapped cleanly with zero overflow */}
        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2 md:hidden">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <nav className="flex items-center gap-1">
              {navItems.map((item) => {
                const isActive = item.exact
                  ? pathname === item.href || pathname.startsWith("/rooms/")
                  : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                      isActive
                        ? "bg-slate-900 text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={openNewRoom}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 text-slate-600" />
                <span>Room</span>
              </button>
              <button
                type="button"
                onClick={openAddTenant}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 whitespace-nowrap"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Tenant</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {isDemoAccount && (
        <div className="border-b border-sky-200 bg-sky-50/90">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs text-sky-900 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0 text-sky-600" />
              <span>
                You are viewing the public <strong>Rentt Demo Workspace</strong>.
                Create a free account to manage your own private building.
              </span>
            </div>
            <form action={signOutAction}>
              <button
                type="submit"
                className="inline-flex items-center rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-900 transition hover:bg-sky-100"
              >
                Create Free Account
              </button>
            </form>
          </div>
        </div>
      )}

      {navToast && (
        <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-sm">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            {navToast}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {children}
      </main>

      {/* Rename Workspace Modal */}
      {showRenameModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Rename Workspace"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <Pencil className="h-4 w-4 text-slate-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Rename Workspace
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowRenameModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveWorkspaceName}
              className="space-y-4 px-5 py-4"
            >
              {renameError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{renameError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="workspace-name-input"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Building / Workspace Name
                </label>
                <input
                  id="workspace-name-input"
                  type="text"
                  required
                  maxLength={60}
                  autoFocus
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  placeholder="e.g. Sunset Suites or My Apartment"
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Saved to your account profile and shown across your dashboard.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowRenameModal(false)}
                  className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={renameSaving}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {renameSaving ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Room Modal */}
      {showNewRoomModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Create New Room"
        >
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2">
                <DoorClosed className="h-4 w-4 text-slate-600" />
                <h2 className="text-base font-bold text-slate-900">
                  Add New Room
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowNewRoomModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRoom} className="space-y-4 px-6 py-5">
              {roomError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{roomError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Room Number
                </label>
                <input
                  type="text"
                  required
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                  placeholder="e.g. 115 or 201"
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Base Monthly Rent ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={baseRent}
                    onChange={(e) => setBaseRent(e.target.value)}
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Initial Status
                  </label>
                  <select
                    value={roomStatus}
                    onChange={(e) =>
                      setRoomStatus(e.target.value as RoomStatus)
                    }
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="vacant">Vacant</option>
                    <option value="occupied">Occupied</option>
                    <option value="maintenance">Maintenance</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewRoomModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={roomSaving}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {roomSaving ? "Adding..." : "Create Room"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Add Tenant Modal */}
      {showAddTenantModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Add New Tenant"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Add New Tenant
                </h2>
                <p className="text-xs text-slate-500">
                  Add tenant details and optionally upload their Passport or
                  National ID.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddTenantModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddTenant} className="space-y-4 px-6 py-5">
              {tenantError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{tenantError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={tenantName}
                  onChange={(e) => setTenantName(e.target.value)}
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
                    value={tenantPhone}
                    onChange={(e) => setTenantPhone(e.target.value)}
                    placeholder="+66 81-234-5678"
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    ID Type
                  </label>
                  <select
                    value={tenantIdType}
                    onChange={(e) => setTenantIdType(e.target.value as IdType)}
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
                  value={tenantIdNumber}
                  onChange={(e) => setTenantIdNumber(e.target.value)}
                  placeholder="e.g. PA8839201"
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  ID / Passport Scan (Optional — Private Bucket)
                </label>
                <label className="mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-center transition hover:border-slate-400">
                  <Upload className="h-4 w-4 text-slate-500" />
                  <span className="mt-1 text-xs font-medium text-slate-700">
                    {tenantFile
                      ? tenantFile.name
                      : "Upload JPG, PNG, WebP, or PDF (max 10 MB)"}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) =>
                      setTenantFile(e.target.files?.[0] ?? null)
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
                  value={tenantNotes}
                  onChange={(e) => setTenantNotes(e.target.value)}
                  placeholder="Payment preferences, parking slot, emergency contact..."
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddTenantModal(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={tenantSaving}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {tenantSaving ? "Saving..." : "Save Tenant"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
