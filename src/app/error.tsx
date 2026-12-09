"use client";

import { QueryErrorState } from "@/components/QueryErrorState";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-12">
      <QueryErrorState
        title="Something went wrong"
        message={
          error?.message ||
          "An unexpected error occurred while loading this page."
        }
        onRetry={reset}
      />
    </div>
  );
}
