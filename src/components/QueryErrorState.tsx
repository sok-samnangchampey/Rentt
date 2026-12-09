"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface QueryErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export function QueryErrorState({
  title = "Unable to load data",
  message = "We couldn't reach the database right now. Please check your connection and try again.",
  onRetry,
}: QueryErrorStateProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleRetry() {
    if (onRetry) {
      onRetry();
      return;
    }
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-xl py-8 sm:py-12">
      <div className="rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-base font-bold text-slate-900">{title}</h2>
        <p className="mt-1.5 text-sm text-slate-600">{message}</p>
        <div className="mt-5">
          <button
            type="button"
            disabled={isPending}
            onClick={handleRetry}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isPending ? "animate-spin" : ""}`}
            />
            {isPending ? "Retrying..." : "Retry"}
          </button>
        </div>
      </div>
    </div>
  );
}
