"use client";

import { useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import AdminNav from "@/components/AdminNav";

// Admin pages depend on client-side auth state and the theme. Render them on
// demand (never statically prerender) to avoid hydration mismatches (React
// error #418) caused by server/client state differences.
export const dynamic = "force-dynamic";

export default function AdminLayout({ children }) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <AuthGuard adminOnly>
      <section className="mx-auto min-h-[65vh] max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Zameen Dost</p>
            <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-950 dark:text-slate-100">Admin workspace</h1>
          </div>
          <span className="rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 dark:border-blue-900/50 dark:bg-blue-900/30 dark:text-blue-300">Content administration</span>
        </div>
        <div className={`grid min-w-0 gap-5 ${collapsed ? "lg:grid-cols-[64px_minmax(0,1fr)]" : "lg:grid-cols-[210px_minmax(0,1fr)]"} lg:gap-7`}>
          <AdminNav collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
          <main className="min-w-0">{children}</main>
        </div>
      </section>
    </AuthGuard>
  );
}
