"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getCurrentUser, refreshCurrentUser } from "@/lib/auth";

function GuardLoading() {
  return (
    <div className="flex min-h-[45vh] items-center justify-center px-4" role="status" aria-live="polite">
      <div className="rounded-2xl border border-white/70 bg-white/75 px-6 py-5 text-center shadow-lg shadow-blue-900/5 backdrop-blur">
        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
        <p className="text-sm font-medium text-slate-600">Checking your account…</p>
      </div>
    </div>
  );
}

function BackendUnavailable({ onRetry }) {
  return (
    <div className="mx-auto flex min-h-[45vh] max-w-xl items-center justify-center px-4 py-12 text-center">
      <div className="rounded-3xl border border-amber-200 bg-amber-50 p-7 shadow-lg">
        <p className="text-3xl">🔌</p>
        <h2 className="mt-3 text-xl font-black text-slate-900">Backend connection unavailable</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">Start the Laravel API and verify the <code className="rounded bg-white px-1.5 py-0.5">LARAVEL_API_ORIGIN</code> setting, then retry.</p>
        <button type="button" onClick={onRetry} className="mt-5 rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white">Retry connection</button>
      </div>
    </div>
  );
}

export default function AuthGuard({ children, adminOnly = false }) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const [status, setStatus] = useState("loading");

  const checkAccess = useCallback(async () => {
    setStatus("loading");
    // Retry transient backend failures a few times before declaring the backend offline.
    // The Next.js /api proxy can momentarily fail (cold start, backend restart) even though
    // the backend is reachable; a short retry avoids flashing the "Backend connection
    // unavailable" screen for a transient hiccup.
    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const user = await refreshCurrentUser();
        if (!user) {
          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
          return;
        }
        if (adminOnly && user.role !== "admin") {
          router.replace("/training");
          return;
        }
        setStatus("authorized");
        return;
      } catch (error) {
        // Auth errors redirect immediately; only network/server errors are retried.
        if (error.status === 401 || error.status === 403) {
          router.replace(`/login?next=${encodeURIComponent(pathname)}`);
          return;
        }
        if (attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
        }
      }
    }
    setStatus("offline");
  }, [adminOnly, pathname, router]);

  useEffect(() => {
    checkAccess();
    const onAuthChange = () => {
      const user = getCurrentUser();
      if (!user) {
        setStatus("loading");
        router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      } else if (adminOnly && user.role !== "admin") {
        router.replace("/training");
      } else {
        setStatus("authorized");
      }
    };
    const onStorage = () => checkAccess();
    window.addEventListener("zd:auth-change", onAuthChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("zd:auth-change", onAuthChange);
      window.removeEventListener("storage", onStorage);
    };
  }, [adminOnly, checkAccess, pathname, router]);

  if (status === "offline") return <BackendUnavailable onRetry={checkAccess} />;
  if (status !== "authorized") return <GuardLoading />;
  return children;
}
