"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  DoorOpen,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Pencil,
  Phone,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { signOutAction } from "@/app/actions";
import { APP_NAME, DEFAULT_WORKSPACE_NAME } from "@/lib/branding";
import { createClient } from "@/lib/supabase/client";

interface AppShellProps {
  children: React.ReactNode;
  isDemoMode?: boolean;
  isDemoAccount?: boolean;
  workspaceName?: string;
  userEmail?: string | null;
  contactPhone?: string | null;
}

export function AppShell({
  children,
  isDemoMode = false,
  isDemoAccount = false,
  workspaceName = DEFAULT_WORKSPACE_NAME,
  userEmail = null,
  contactPhone = null,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [displayWorkspaceName, setDisplayWorkspaceName] =
    useState(workspaceName);
  const [displayContactPhone, setDisplayContactPhone] = useState(
    contactPhone ?? ""
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameDraft, setRenameDraft] = useState(workspaceName);
  const [renameSaving, setRenameSaving] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);

  const [showAccountModal, setShowAccountModal] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState(contactPhone ?? "");
  const [phoneSaving, setPhoneSaving] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const [navToast, setNavToast] = useState<string | null>(null);

  useEffect(() => {
    setDisplayWorkspaceName(workspaceName);
  }, [workspaceName]);

  useEffect(() => {
    setDisplayContactPhone(contactPhone ?? "");
  }, [contactPhone]);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const navItems = [
    {
      href: "/",
      label: "Dashboard",
      icon: LayoutDashboard,
      isActive: pathname === "/",
    },
    {
      href: "/rooms",
      label: "Rooms",
      icon: DoorOpen,
      isActive: pathname === "/rooms" || pathname.startsWith("/rooms/"),
    },
    {
      href: "/tenants",
      label: "Tenants",
      icon: Users,
      isActive: pathname === "/tenants" || pathname.startsWith("/tenants/"),
    },
  ];

  function showToast(msg: string) {
    setNavToast(msg);
    setTimeout(() => setNavToast(null), 4000);
  }

  function openRenameWorkspace() {
    setMobileMenuOpen(false);
    setRenameDraft(displayWorkspaceName);
    setRenameError(null);
    setShowRenameModal(true);
  }

  function openAccountPhoneModal() {
    if (isDemoAccount) return;
    setMobileMenuOpen(false);
    setPhoneDraft(displayContactPhone);
    setPhoneError(null);
    setShowAccountModal(true);
  }

  async function handleSaveContactPhone(e: React.FormEvent) {
    e.preventDefault();
    if (isDemoAccount) {
      setPhoneError("The public demo account profile cannot be edited.");
      return;
    }

    const trimmed = phoneDraft.trim();
    setPhoneError(null);
    setPhoneSaving(true);

    try {
      if (!isDemoMode) {
        const supabase = createClient();
        const { error } = await supabase.auth.updateUser({
          data: { contact_phone: trimmed || null },
        });
        if (error) {
          setPhoneError(error.message);
          setPhoneSaving(false);
          return;
        }
      }

      setDisplayContactPhone(trimmed);
      setPhoneSaving(false);
      setShowAccountModal(false);
      showToast(
        trimmed ? "Contact phone updated." : "Contact phone cleared."
      );
      router.refresh();
    } catch (err) {
      setPhoneError(
        err instanceof Error
          ? err.message
          : "Unable to update contact phone right now."
      );
      setPhoneSaving(false);
    }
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

  const renderSidebarContent = (isMobileDrawer = false) => (
    <div className="flex h-full flex-col bg-white">
      {/* Top: Brand + Editable Workspace Name */}
      <div className="flex min-h-16 shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3">
        <Link
          href="/"
          onClick={() => setMobileMenuOpen(false)}
          className="flex min-w-0 flex-1 items-center gap-2.5"
        >
          <img
            src="/logo.png"
            alt="Rentt Logo"
            className="h-8 w-8 shrink-0 object-contain mix-blend-multiply"
          />
          <div className="min-w-0 leading-snug">
            <span className="block text-[13.5px] font-bold leading-snug tracking-tight text-slate-900 break-words">
              {displayWorkspaceName}
            </span>
            <span className="block text-[11px] font-medium text-slate-500">
              {APP_NAME}
            </span>
          </div>
        </Link>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={openRenameWorkspace}
            title="Rename workspace"
            aria-label="Rename workspace"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          {isMobileDrawer && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Middle: Navigation */}
      <div className="flex-1 overflow-y-auto px-3.5 py-5">
        <nav className="space-y-1" aria-label="Main navigation">
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  item.isActive
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    item.isActive ? "text-white" : "text-slate-400"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom: User Email / Contact Phone / Demo Badge + Sign Out */}
      <div className="mt-auto shrink-0 border-t border-slate-200/80 p-4 space-y-3">
        <div className="flex items-start justify-between gap-2 px-1">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-800">
              {userEmail || (isDemoAccount ? "demo@rentt.app" : "Signed in")}
            </p>
            {displayContactPhone ? (
              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                {displayContactPhone}
              </p>
            ) : (
              <p className="mt-0.5 text-[11px] text-slate-400">
                {isDemoAccount
                  ? "Public Demo Account"
                  : isDemoMode
                    ? "Local Demo Preview"
                    : "Landlord Account"}
              </p>
            )}
          </div>

          {isDemoAccount || isDemoMode ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
              <ShieldCheck className="h-3 w-3 text-sky-600" />
              Demo
            </span>
          ) : (
            <button
              type="button"
              onClick={openAccountPhoneModal}
              title={
                displayContactPhone
                  ? "Edit contact phone"
                  : "Add contact phone"
              }
              aria-label="Account and contact phone"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <Phone className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <form action={signOutAction}>
          <button
            type="submit"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      {/* Desktop Fixed Left Sidebar (lg+) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-slate-200 bg-white lg:flex">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Minimal Top Bar (< lg) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <img
              src="/logo.png"
              alt="Rentt Logo"
              className="h-8 w-8 shrink-0 object-contain mix-blend-multiply"
            />
            <span className="truncate text-sm font-bold tracking-tight text-slate-900">
              {displayWorkspaceName}
            </span>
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

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={mobileMenuOpen}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {/* Mobile Slide-Over Navigation Drawer (< lg) */}
      <div
        className={`fixed inset-0 z-50 lg:hidden transition-opacity duration-200 ${
          mobileMenuOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
        aria-hidden={!mobileMenuOpen}
      >
        {/* Backdrop */}
        <div
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
          onClick={() => setMobileMenuOpen(false)}
        />

        {/* Slide-Over Panel */}
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className={`fixed inset-y-0 left-0 flex w-72 max-w-[82vw] flex-col bg-white shadow-2xl transition-transform duration-200 ease-out ${
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          {renderSidebarContent(true)}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-72">
        {isDemoAccount && (
          <div className="border-b border-sky-200 bg-sky-50/90">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs text-sky-900 sm:px-6 lg:px-8">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 shrink-0 text-sky-600" />
                <span>
                  You are viewing the public{" "}
                  <strong>Rentt Demo Workspace</strong>. Create a free account
                  to manage your own private building.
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
          <div className="mx-auto w-full max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-sm">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {navToast}
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
      </div>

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

      {/* Account & Contact Phone Modal (non-demo users only) */}
      {showAccountModal && !isDemoAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Account & Contact Phone"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-slate-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Account &amp; Phone
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveContactPhone}
              className="space-y-4 px-5 py-4"
            >
              {phoneError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{phoneError}</span>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold text-slate-700">Email</p>
                <p className="mt-1 truncate rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  {userEmail || "Signed in"}
                </p>
              </div>

              <div>
                <label
                  htmlFor="account-contact-phone"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Contact Phone Number
                </label>
                <input
                  id="account-contact-phone"
                  type="tel"
                  autoComplete="tel"
                  autoFocus
                  value={phoneDraft}
                  onChange={(e) => setPhoneDraft(e.target.value)}
                  placeholder="+855 12 345 678"
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Include country code, e.g. +855. Leave blank to clear.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAccountModal(false)}
                  className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={phoneSaving}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {phoneSaving ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
