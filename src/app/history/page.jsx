"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Activity, ArrowRight, BookOpen, CheckCircle2, Clock3, RefreshCw } from "lucide-react";
import AuthGuard from "@/components/AuthGuard";
import { getTrainingCourses } from "@/lib/content";
import { getProgress } from "@/lib/progress";

const safeSeconds = (value) => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
const percent = (done, total) => total > 0 ? Math.min(100, Math.round(done / total * 100)) : 0;

function HistoryDashboard() {
  const [data, setData] = useState({ courses: [], progress: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [courses, progress] = await Promise.all([getTrainingCourses(), getProgress()]);
      if (!Array.isArray(courses) || !progress || typeof progress !== "object" || !progress.courses || typeof progress.courses !== "object") {
        throw new Error("The training history returned an unexpected response.");
      }
      setData({ courses, progress: progress.courses });
    } catch (cause) {
      setError(cause?.message || "Unable to load your training progress.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const changed = () => refresh();
    window.addEventListener("zd:progress-change", changed);
    window.addEventListener("zd:auth-change", changed);
    return () => {
      window.removeEventListener("zd:progress-change", changed);
      window.removeEventListener("zd:auth-change", changed);
    };
  }, [refresh]);

  const rows = data.courses.map((course) => {
    const progress = data.progress[course.slug] || {};
    const seconds = safeSeconds(progress.seconds);
    const target = safeSeconds(progress.estimatedSeconds || Number(course.estimatedMinutes || 0) * 60);
    return {
      ...course, seconds, target,
      completed: progress.completed === true,
      progress: percent(seconds, target),
      sections: progress.sections && typeof progress.sections === "object" ? progress.sections : {},
    };
  });
  const completed = rows.filter((row) => row.completed).length;
  const inProgress = rows.filter((row) => row.seconds > 0 && !row.completed).length;
  const total = rows.length;
  const totalMinutes = Math.floor(rows.reduce((sum, row) => sum + row.seconds, 0) / 60);

  return (
    <div className="mx-auto min-h-[60vh] max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Learning history</p><h1 className="mt-2 text-3xl font-extrabold text-slate-950 dark:text-white">Your progress</h1><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Actual saved training time and completion records, grouped by module.</p></div>
        <button type="button" onClick={refresh} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"><RefreshCw size={16} /> Refresh</button>
      </div>
      {loading && <p role="status" className="rounded-xl border border-slate-200 p-5 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-300">Loading saved progress…</p>}
      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"><p>{error}</p><button onClick={refresh} type="button" className="mt-3 font-bold underline">Try again</button></div>}
      {!loading && !error && <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Assigned modules", value: total, Icon: BookOpen },
            { label: "Completed", value: completed, Icon: CheckCircle2 },
            { label: "In progress", value: inProgress, Icon: Activity },
            { label: "Recorded minutes", value: totalMinutes, Icon: Clock3 },
          ].map(({ label, value, Icon }) => <div key={label} className="zd-section-card rounded-2xl border p-5"><Icon size={20} className="text-blue-700 dark:text-blue-300" /><p className="mt-4 text-3xl font-extrabold text-slate-950 dark:text-white">{value}</p><p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</p></div>)}
        </div>
        <section className="mt-8"><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl font-bold text-slate-950 dark:text-white">Module progress</h2><p className="text-sm text-slate-500 dark:text-slate-400">{total ? `${percent(completed, total)}% completed` : "No assigned modules"}</p></div>
          {rows.length === 0 && <p className="zd-section-card rounded-xl border p-5 text-sm text-slate-600 dark:text-slate-300">There are no assigned training modules for your current role.</p>}
          <div className="space-y-3">{rows.map((row) => <article key={row.slug} className="zd-section-card rounded-2xl border p-5">
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="text-base font-bold text-slate-950 dark:text-white">{row.title}</h3><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{Math.floor(row.seconds / 60)} of {Math.ceil(row.target / 60)} target minutes · {row.completed ? "Completed" : row.seconds ? "In progress" : "Not started"}</p></div><Link href={`/training/${encodeURIComponent(row.slug)}`} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl border border-blue-100 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50 dark:border-blue-900 dark:text-blue-300">View <ArrowRight size={14} /></Link></div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700" role="progressbar" aria-label={`${row.title} reading time`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={row.progress}><div className="h-full rounded-full bg-blue-700 dark:bg-blue-400" style={{ width: `${row.progress}%` }} /></div>
            {Object.keys(row.sections).length > 0 && <div className="mt-4 flex flex-wrap gap-2">{Object.entries(row.sections).map(([slug, seconds]) => <span key={slug} className="rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{slug.replaceAll("-", " ")} · {Math.floor(safeSeconds(seconds) / 60)} min</span>)}</div>}
          </article>)}</div>
        </section>
        <p className="mt-7 text-xs leading-6 text-slate-500 dark:text-slate-400">This page uses saved training progress. The current API does not provide individual document-open timestamps or a full chronological activity ledger, so those historical events are not invented or shown as if they were recorded. Reading-time progress is separate from module completion, which can also require an assessment.</p>
      </>}
    </div>
  );
}
export default function HistoryPage() { return <AuthGuard><HistoryDashboard /></AuthGuard>; }
