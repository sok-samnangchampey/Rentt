"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  KeyRound,
  Lock,
} from "lucide-react";
import { APP_NAME } from "@/lib/branding";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const DEMO_EMAIL = "demo@rentt.app";

function decodeParam(raw: string | null): string | null {
  if (!raw) return null;
  try {
    return decodeURIComponent(raw.replace(/\+/g, " ")).trim() || null;
  } catch {
    return raw.trim() || null;
  }
}

export default function ResetPasswordPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();
  const didInitRef = useRef(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [isDemoUser, setIsDemoUser] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diagnosticError, setDiagnosticError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // One-time recovery initialization guarded by useRef against React Strict Mode double-mount
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;

    if (!configured) {
      setDiagnosticError("Supabase environment variables are not configured.");
      setCheckingSession(false);
      return;
    }

    const supabase = createClient();

    async function initRecoverySession() {
      let detail: string | null = null;

      try {
        const searchParams = new URLSearchParams(window.location.search);
        const rawHash = window.location.hash.startsWith("#")
          ? window.location.hash.slice(1)
          : window.location.hash;
        const hashParams = new URLSearchParams(rawHash);

        const hashAccessToken = hashParams.get("access_token");
        const hashRefreshToken = hashParams.get("refresh_token");
        const hashError = hashParams.get("error");
        const hashErrorDesc = decodeParam(hashParams.get("error_description"));

        const searchCode = searchParams.get("code");
        const searchTokenHash = searchParams.get("token_hash");
        const searchType = searchParams.get("type");
        const searchError = searchParams.get("error");
        const searchErrorDesc = decodeParam(
          searchParams.get("error_description")
        );

        const applyVerifiedUser = (email?: string | null) => {
          if (email?.toLowerCase() === DEMO_EMAIL) {
            setIsDemoUser(true);
            setHasRecoverySession(false);
            setError("The public demo account password cannot be changed.");
          } else {
            setHasRecoverySession(true);
            setError(null);
            setDiagnosticError(null);
          }
        };

        // 1. Cross-device implicit hash tokens (#access_token=...&refresh_token=...)
        if (hashAccessToken && hashRefreshToken) {
          const { data, error: sessionError } = await supabase.auth.setSession({
            access_token: hashAccessToken,
            refresh_token: hashRefreshToken,
          });

          // Clear hash ONLY AFTER setSession has completely resolved
          window.history.replaceState(null, "", "/reset-password");

          if (!sessionError && data.user) {
            applyVerifiedUser(data.user.email);
            return;
          }

          detail =
            sessionError?.message ||
            "Could not establish session from recovery link tokens.";
        }

        // 2. Fallback: PKCE authorization code (?code=...)
        if (searchCode) {
          const { data, error: codeError } =
            await supabase.auth.exchangeCodeForSession(searchCode);

          window.history.replaceState(null, "", "/reset-password");

          if (!codeError && data.user) {
            applyVerifiedUser(data.user.email);
            return;
          }

          detail =
            codeError?.message || "Could not exchange password recovery code.";
        }

        // 3. Fallback: OTP token hash (?token_hash=...&type=recovery)
        if (searchTokenHash && searchType) {
          const { data, error: otpError } = await supabase.auth.verifyOtp({
            token_hash: searchTokenHash,
            type: searchType as EmailOtpType,
          });

          window.history.replaceState(null, "", "/reset-password");

          if (!otpError && data.user) {
            applyVerifiedUser(data.user.email);
            return;
          }

          detail =
            otpError?.message || "Could not verify password recovery token.";
        }

        // 4. Record any explicit Supabase error returned in hash or query params
        if (hashErrorDesc || searchErrorDesc || hashError || searchError) {
          detail =
            hashErrorDesc ||
            searchErrorDesc ||
            hashError ||
            searchError ||
            detail;
          if (rawHash || window.location.search) {
            window.history.replaceState(null, "", "/reset-password");
          }
        }

        // 5. Final check: existing authenticated / recovery session (e.g. after reload or callback)
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (user) {
          applyVerifiedUser(user.email);
          return;
        }

        if (!detail && userError?.message) {
          detail = userError.message;
        }

        setHasRecoverySession(false);
        setDiagnosticError(detail);
      } catch (err) {
        setHasRecoverySession(false);
        setDiagnosticError(
          err instanceof Error
            ? err.message
            : "Unexpected error verifying password reset link."
        );
      } finally {
        setCheckingSession(false);
      }
    }

    void initRecoverySession();
  }, [configured]);

  // Separate auth-state listener so cleanup never interferes with one-time init
  useEffect(() => {
    if (!configured) return;
    const supabase = createClient();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (
        (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") &&
        session?.user
      ) {
        if (session.user.email?.toLowerCase() === DEMO_EMAIL) {
          setIsDemoUser(true);
          setHasRecoverySession(false);
          setError("The public demo account password cannot be changed.");
        } else {
          setHasRecoverySession(true);
          setError(null);
          setDiagnosticError(null);
        }
        setCheckingSession(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [configured]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (isDemoUser) {
      setError("The public demo account password cannot be changed.");
      return;
    }

    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user?.email?.toLowerCase() === DEMO_EMAIL) {
        setError("The public demo account password cannot be changed.");
        setLoading(false);
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setError(updateError.message);
        setLoading(false);
        return;
      }

      setSuccess(true);
      setLoading(false);

      setTimeout(() => {
        router.push("/");
        router.refresh();
      }, 1400);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update your password right now."
      );
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm">
            <Building2 className="h-6 w-6" />
          </div>
        </div>
        <h1 className="mt-5 text-center text-2xl font-bold tracking-tight text-slate-900">
          Reset Your Password
        </h1>
        <p className="mt-1.5 text-center text-sm text-slate-600">
          Choose a new password for your {APP_NAME} account
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-7 shadow-sm sm:px-8">
          {checkingSession ? (
            <div className="py-8 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                <KeyRound className="h-5 w-5 animate-pulse" />
              </div>
              <p className="mt-3 text-sm font-medium text-slate-600">
                Verifying your reset link...
              </p>
            </div>
          ) : success ? (
            <div className="space-y-4 py-2 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Password Updated
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Your password has been changed. Redirecting to your
                  dashboard...
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  router.push("/");
                  router.refresh();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                Go to Dashboard
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : !hasRecoverySession ? (
            <div className="space-y-4 py-2 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <AlertCircle className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {isDemoUser
                    ? "Demo Account Protected"
                    : "Reset Link Invalid or Expired"}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  {error ??
                    "Please open the password reset link from your email or request a fresh one from the sign-in screen."}
                </p>
                {diagnosticError && !isDemoUser && (
                  <p className="mt-2 break-words rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-500">
                    Details: {diagnosticError}
                  </p>
                )}
              </div>
              <Link
                href="/login"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Sign In
              </Link>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label
                    htmlFor="new-password"
                    className="block text-sm font-medium text-slate-700"
                  >
                    New Password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="new-password"
                      name="newPassword"
                      type="password"
                      autoComplete="new-password"
                      minLength={6}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="confirm-password"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Confirm Password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="confirm-password"
                      name="confirmPassword"
                      type="password"
                      autoComplete="new-password"
                      minLength={6}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? "Updating password..." : "Update Password"}
                  {!loading && <ArrowRight className="h-4 w-4" />}
                </button>
              </form>

              <div className="mt-5 text-center">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition hover:text-slate-900"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Sign In
                </Link>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
