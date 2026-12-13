import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { APP_NAME } from "@/lib/branding";

export const metadata: Metadata = {
  title: `Privacy Policy — ${APP_NAME}`,
  description: `How ${APP_NAME} collects, stores, and protects your account and apartment management data.`,
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="mx-auto max-w-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <img
              src="/logo.png"
              alt="Rentt Logo"
              className="h-9 w-9 object-contain mix-blend-multiply"
            />
            <span className="text-base font-bold tracking-tight text-slate-900">
              {APP_NAME}
            </span>
          </Link>

          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </Link>
        </div>

        {/* Policy Card */}
        <article className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 sm:p-10">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Privacy Policy
          </div>

          <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {APP_NAME} Privacy Policy
          </h1>
          <p className="mt-2 text-xs text-slate-500">
            Last updated: December 2026
          </p>

          <div className="mt-8 space-y-6 text-sm leading-relaxed text-slate-600">
            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900">
                1. Information We Collect
              </h2>
              <p>
                When you create an account or sign in to {APP_NAME} using email
                or Google Sign-In, we collect your email address and basic
                account profile details needed to authenticate your session. You
                may also optionally provide a contact phone number and a custom
                workspace name.
              </p>
              <p>
                Inside your workspace, we store the apartment management records
                you choose to enter — including room details, tenant contact
                details, lease terms, invoices, payment records, and any
                Passport or National ID scans you upload.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900">
                2. How We Use Your Information
              </h2>
              <p>
                Your data is used solely to operate your private apartment
                management workspace, calculate rent balances and lease alerts,
                authenticate your account, and send password recovery links when
                requested. We do not sell, rent, or share your personal or
                tenant information with third parties for marketing or
                advertising.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900">
                3. Data Isolation &amp; Security
              </h2>
              <p>
                {APP_NAME} is built on Supabase Auth, PostgreSQL Row Level
                Security (RLS), and private object storage. Every record and
                uploaded ID document is isolated per authenticated user account
                and accessed only through authenticated sessions or short-lived
                signed URLs.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900">
                4. Google Sign-In Data
              </h2>
              <p>
                If you choose &ldquo;Continue with Google,&rdquo; {APP_NAME}{" "}
                requests only standard sign-in profile information (your email
                address and basic profile) via Google OAuth to authenticate your
                account. We do not access your Gmail messages, Google Drive
                files, contacts, or other Google services.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-slate-900">
                5. Your Control &amp; Data Deletion
              </h2>
              <p>
                You can update or delete your rooms, tenant records, payment
                entries, workspace name, and optional contact phone number at
                any time from within your dashboard. To request complete account
                deletion, please contact the workspace administrator.
              </p>
            </section>
          </div>
        </article>

        <p className="mt-6 text-center text-xs text-slate-400">
          {APP_NAME} — Multi-Tenant Apartment Management
        </p>
      </div>
    </div>
  );
}
