"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  Phone,
  Sparkles,
} from "lucide-react";
import { APP_NAME } from "@/lib/branding";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const DEMO_EMAIL = "demo@rentt.app";

function GoogleIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.02c-1.08.72-2.46 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.12A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.27V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.12Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.78c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.12C6.23 6.89 8.88 4.78 12 4.78Z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();

  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  // Surface OAuth callback errors if redirected back with ?error=...
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const callbackError = params.get("error");
    if (callbackError) {
      setError(
        callbackError === "auth_callback_failed"
          ? "Google sign-in could not be completed. Please try again."
          : callbackError
      );
      window.history.replaceState(null, "", "/login");
    }
  }, []);

  const anyBusy = loading || googleLoading || demoLoading;

  async function handleGoogleSignIn() {
    setError(null);
    setNotice(null);

    if (!configured) {
      setError(
        "Supabase credentials are not configured yet. Copy .env.local.example to .env.local and add your Supabase project keys."
      );
      return;
    }

    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (oauthError) {
        setError(oauthError.message);
        setGoogleLoading(false);
      }
      // On success, browser redirects to Google OAuth consent screen.
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to start Google Sign-In right now."
      );
      setGoogleLoading(false);
    }
  }

  async function handleDemoLogin() {
    setError(null);
    setNotice(null);

    if (!configured) {
      setError(
        "Supabase credentials are not configured yet. Copy .env.local.example to .env.local and add your Supabase project keys."
      );
      return;
    }

    setDemoLoading(true);
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: DEMO_EMAIL,
        password: "DemoUser2026!",
      });

      if (signInError) {
        setError(signInError.message);
        setDemoLoading(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign in to the demo workspace right now."
      );
      setDemoLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const normalizedEmail = email.trim().toLowerCase();

    if (mode === "forgot") {
      if (normalizedEmail === DEMO_EMAIL) {
        setError("The public demo account password cannot be changed.");
        return;
      }

      if (!configured) {
        setError(
          "Supabase credentials are not configured yet. Copy .env.local.example to .env.local and add your Supabase project keys."
        );
        return;
      }

      setLoading(true);
      try {
        const resetClient = createSupabaseClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!,
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          {
            auth: {
              flowType: "implicit",
              persistSession: false,
              autoRefreshToken: false,
              detectSessionInUrl: false,
            },
          }
        );
        const redirectTo = `${window.location.origin}/reset-password`;
        const { error: resetError } =
          await resetClient.auth.resetPasswordForEmail(normalizedEmail, {
            redirectTo,
          });

        if (resetError) {
          setError(resetError.message);
          setLoading(false);
          return;
        }

        setNotice(
          `If an account exists for ${email.trim()}, a password reset link has been sent. Please check your inbox.`
        );
        setLoading(false);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to send a password reset email right now."
        );
        setLoading(false);
      }
      return;
    }

    if (!configured) {
      setError(
        "Supabase credentials are not configured yet. Copy .env.local.example to .env.local and add your Supabase project keys."
      );
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();

      if (mode === "signup") {
        const trimmedPhone = contactPhone.trim();
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: trimmedPhone
            ? {
                data: {
                  contact_phone: trimmedPhone,
                },
              }
            : undefined,
        });

        if (signUpError) {
          setError(signUpError.message);
          setLoading(false);
          return;
        }

        if (data.session) {
          router.push("/");
          router.refresh();
          return;
        }

        setNotice(
          "Account created! Check your email to confirm your address, then sign in."
        );
        setMode("signin");
        setLoading(false);
        return;
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError(signInError.message);
        setLoading(false);
        return;
      }

      router.push("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to authenticate right now."
      );
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <img
          src="/logo.png"
          alt="Rentt Logo"
          className="h-14 w-14 object-contain mx-auto mb-3 mix-blend-multiply"
        />
        <h1 className="text-center text-2xl font-bold tracking-tight text-slate-900">
          {APP_NAME}
        </h1>
        <p className="mt-1.5 text-center text-sm text-slate-600">
          {mode === "forgot"
            ? "Enter your email to receive a password reset link"
            : "Apartment rent, lease, and payment tracker for independent landlords."}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-7 shadow-sm sm:px-8">
          {/* Mode Tabs (hidden on Forgot Password view) */}
          {mode !== "forgot" && (
            <div className="mb-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                }}
                className={`rounded-lg py-2 transition ${
                  mode === "signin"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
                  setNotice(null);
                }}
                className={`rounded-lg py-2 transition ${
                  mode === "signup"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          {!configured && (
            <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-semibold">Supabase Setup Required</p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-800">
                    Copy{" "}
                    <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
                      .env.local.example
                    </code>{" "}
                    to{" "}
                    <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
                      .env.local
                    </code>{" "}
                    and fill in your Supabase URL and keys, then restart the dev
                    server.
                  </p>
                </div>
              </div>
            </div>
          )}

          {notice && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Google OAuth Button (separated cleanly above email form on Sign In / Create Account) */}
          {mode !== "forgot" && (
            <>
              <button
                type="button"
                disabled={anyBusy}
                onClick={handleGoogleSignIn}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {googleLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
                ) : (
                  <GoogleIcon className="h-4 w-4" />
                )}
                <span>
                  {googleLoading
                    ? "Redirecting to Google..."
                    : "Continue with Google"}
                </span>
              </button>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200" />
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  or continue with email
                </span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-slate-700"
              >
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@yourbuilding.com"
                  className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                />
              </div>
            </div>

            {mode !== "forgot" && (
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="password"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Password
                  </label>
                  {mode === "signin" && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("forgot");
                        setError(null);
                        setNotice(null);
                      }}
                      className="text-xs font-semibold text-slate-600 transition hover:text-slate-900 hover:underline underline-offset-2"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete={
                      mode === "signup" ? "new-password" : "current-password"
                    }
                    minLength={6}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                  />
                </div>
              </div>
            )}

            {mode === "signup" && (
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="contact-phone"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Phone Number
                  </label>
                  <span className="text-[11px] font-medium text-slate-400">
                    Optional
                  </span>
                </div>
                <div className="relative mt-1.5">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="contact-phone"
                    name="contactPhone"
                    type="tel"
                    autoComplete="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+855 12 345 678"
                    className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Include country code, e.g. +855
                </p>
              </div>
            )}

            <button
              type="submit"
              disabled={anyBusy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading
                ? mode === "forgot"
                  ? "Sending reset link..."
                  : mode === "signup"
                    ? "Creating account..."
                    : "Signing in..."
                : mode === "forgot"
                  ? "Send Reset Link"
                  : mode === "signup"
                    ? "Create Private Workspace"
                    : "Sign in to Dashboard"}
              {!loading && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          {mode === "forgot" ? (
            <div className="mt-5 text-center">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                  setNotice(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Sign In
              </button>
            </div>
          ) : (
            <>
              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200" />
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  or
                </span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>

              <button
                type="button"
                disabled={anyBusy}
                onClick={handleDemoLogin}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4 text-amber-500" />
                {demoLoading
                  ? "Opening Demo Workspace..."
                  : "Try Demo Workspace (No Sign Up)"}
              </button>
            </>
          )}
        </div>

        <p className="mt-6 text-center text-xs text-slate-500">
          Multi-tenant data isolation powered by Supabase Auth &amp; Row Level
          Security ·{" "}
          <Link
            href="/privacy"
            className="font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
          >
            Privacy Policy
          </Link>
        </p>
      </div>
    </div>
  );
}
