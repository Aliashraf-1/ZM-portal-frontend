"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, ArrowRight, BookOpen, CheckCircle2, Clock3, RefreshCw } from "lucide-react";
import AuthGuard from "@/components/AuthGuard";
import { getTrainingCourses } from "@/lib/content";
import { getProgress } from "@/lib/progress";
import { apiRequest, getApiToken } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";

const safeSeconds = (value) => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
const percent = (done, total) => total > 0 ? Math.min(100, Math.round(done / total * 100)) : 0;

const scopeKey = () => { const user = getCurrentUser(); return JSON.stringify([getApiToken(), user?.id, user?.role, user?.selectedRoleId]); };
const displayDate = (value) => { const date = value ? new Date(value) : null; return date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : "Not recorded"; };

function HistoryDashboard() {
  const [data, setData] = useState({ courses: [], progress: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState("");
  const [filter, setFilter] = useState("all");
  const [moreLoading, setMoreLoading] = useState(false);
  const loadEpoch = useRef(0);

  const refresh = useCallback(async () => {
    const epoch = ++loadEpoch.current;
    const scope = scopeKey();
    const current = () => epoch === loadEpoch.current && scopeKey() === scope;
    setLoading(true);
    setError("");
    setHistory(null);
    setHistoryError("");
    setMoreLoading(false);
    try {
      const [courses, progress, detail] = await Promise.all([
        getTrainingCourses(), getProgress(),
        apiRequest("training/history").then((value) => ({ value }), (error) => ({ error })),
      ]);
      if (!current()) return;
      if (!Array.isArray(courses) || !progress || typeof progress !== "object" || !progress.courses || typeof progress.courses !== "object") {
        throw new Error("The training history returned an unexpected response.");
      }
      setData({ courses, progress: progress.courses });
      if (detail.value && Array.isArray(detail.value.documents) && Array.isArray(detail.value.activity) && Array.isArray(detail.value.trend)) {
        setHistory(detail.value);
      } else setHistoryError("Detailed history is unavailable. Your saved module totals are still shown.");
    } catch (cause) {
      if (current()) { setData({ courses: [], progress: {} }); setError(cause?.message || "Unable to load your training progress."); }
    } finally {
      if (current()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let scope = scopeKey();
    refresh();
    const changed = () => refresh();
    const sessionChanged = () => {
      if (scopeKey() !== scope) {
        scope = scopeKey();
        setData({ courses: [], progress: {} });
        setHistory(null);
        refresh();
      }
    };
    window.addEventListener("zd:progress-change", changed);
    window.addEventListener("zd:auth-change", sessionChanged);
    window.addEventListener("storage", sessionChanged);
    return () => {
      loadEpoch.current += 1;
      window.removeEventListener("zd:progress-change", changed);
      window.removeEventListener("zd:auth-change", sessionChanged);
      window.removeEventListener("storage", sessionChanged);
    };
  }, [refresh]);

  async function loadMore() {
    if (moreLoading || !history?.hasMore) return;
    const epoch = loadEpoch.current;
    const scope = scopeKey();
    setMoreLoading(true);
    try {
      const next = await apiRequest("training/history?page=" + (Number(history.page) + 1));
      if (loadEpoch.current !== epoch || scopeKey() !== scope) return;
      if (!Array.isArray(next.activity)) throw new Error("Unexpected activity response");
      setHistory((old) => ({ ...old, page: next.page, hasMore: next.hasMore, activity: [...new Map([...old.activity, ...next.activity].map((event) => [event.id, event])).values()] }));
      setHistoryError("");
    } catch {
      if (loadEpoch.current === epoch && scopeKey() === scope) setHistoryError("More activity could not be loaded. Please try again.");
    } finally {
      if (loadEpoch.current === epoch && scopeKey() === scope) setMoreLoading(false);
    }
  }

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
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="text-base font-bold text-slate-950 dark:text-white">{row.title}</h3><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{Math.floor(row.seconds / 60)} of {Math.ceil(row.target / 60)} target minutes · {row.completed ? "Completed" : row.seconds ? "In progress" : "Not started"}</p></div>{row.isUnlocked !== false ? <Link href={`/training/${encodeURIComponent(row.slug)}`} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-blue-100 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50 dark:border-blue-900 dark:text-blue-300">View <ArrowRight size={14} /></Link> : <span className="shrink-0 text-xs text-slate-500">Locked</span>}</div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700" role="progressbar" aria-label={`${row.title} reading time`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={row.progress}><div className="h-full rounded-full bg-blue-700 dark:bg-blue-400" style={{ width: `${row.progress}%` }} /></div>
            {Object.keys(row.sections).length > 0 && <div className="mt-4 flex flex-wrap gap-2">{Object.entries(row.sections).map(([slug, seconds]) => <span key={slug} className="rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{slug.replaceAll("-", " ")} · {Math.floor(safeSeconds(seconds) / 60)} min</span>)}</div>}
          </article>)}</div>
        </section>
        {historyError && <p role="status" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{historyError}</p>}
        {history && <>
          <section className="mt-8" aria-label="Document history">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="text-xl font-bold text-slate-950 dark:text-white">Document progress</h2><p className="mt-1 text-sm text-slate-500">{history.documents.length} documents in accessible modules</p></div>
              <label className="flex items-center gap-2 text-sm">Status <select value={filter} onChange={(event) => setFilter(event.target.value)} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-800"><option value="all">All documents</option><option value="completed">Completed</option><option value="in_progress">In progress</option><option value="pending">Pending</option><option value="reference">Reference</option></select></label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {history.documents.filter((doc) => filter === "all" || doc.status === filter).map((doc) => <article key={doc.id} className="zd-document-card min-w-0 rounded-2xl border p-4">
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">{doc.courseTitle}{doc.sectionTitle ? " / " + doc.sectionTitle : ""}</p>
                <h3 className="mt-1 font-bold text-slate-950 dark:text-white">{doc.title}</h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{({ completed: "Completed", in_progress: "In progress", pending: "Pending", reference: "Reference material" })[doc.status] || "Unknown status"} · {Math.floor(safeSeconds(doc.seconds) / 60)} min recorded</p>
                {doc.requiredSeconds > 0 && <div className="mt-3 h-2 rounded-full bg-slate-100 dark:bg-slate-700" role="progressbar" aria-label={doc.title + " reading progress"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent(safeSeconds(doc.seconds), safeSeconds(doc.requiredSeconds))}><div className="h-full rounded-full bg-blue-700 dark:bg-blue-400" style={{ width: percent(safeSeconds(doc.seconds), safeSeconds(doc.requiredSeconds)) + "%" }} /></div>}
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Last recorded activity: {displayDate(doc.lastActivityAt)}</p>
                {doc.status === "completed" && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Stored completion date: {displayDate(doc.recordedCompletionAt)}</p>}
              </article>)}
            </div>
            {!history.documents.some((doc) => filter === "all" || doc.status === filter) && <p className="zd-section-card rounded-xl border p-4 text-sm">No documents match this status.</p>}
          </section>
          <section className="zd-section-card mt-8 rounded-2xl border p-4 sm:p-6" aria-label="Recent learning trends">
            <h2 className="text-xl font-bold text-slate-950 dark:text-white">Last 30 days of recorded learning</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Recorded activity only; dates use {history.trendTimezone || "server time"}.</p>
            {history.trend.length ? <div className="mt-5 space-y-2">
              {history.trend.map((day) => <div key={day.date} className="grid grid-cols-[6rem_minmax(0,1fr)_4rem] items-center gap-2 text-xs">
                <span>{day.date}</span><div className="h-2 rounded-full bg-slate-100 dark:bg-slate-700"><div className="h-full rounded-full bg-blue-700 dark:bg-blue-400" style={{ width: percent(safeSeconds(day.seconds), Math.max(1, ...history.trend.map((item) => safeSeconds(item.seconds)))) + "%" }} /></div><span className="text-right">{Math.floor(safeSeconds(day.seconds) / 60)}m</span>
              </div>)}
            </div> : <p className="mt-4 text-sm text-slate-500">No activity events are recorded in this period.</p>}
          </section>
          <section className="mt-8" aria-label="Recent activity">
            <h2 className="mb-4 text-xl font-bold text-slate-950 dark:text-white">Recorded activity</h2>
            {history.activity.length ? <div className="space-y-2">{history.activity.map((event) => <article key={event.id} className="zd-section-card rounded-xl border p-4">
              <p className="font-semibold text-slate-900 dark:text-white">{event.resourceTitle || event.sectionTitle || event.courseTitle || "Training activity"}</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{event.courseTitle} · {safeSeconds(event.seconds)} credited seconds · {displayDate(event.at)}</p>
            </article>)}</div> : <p className="zd-section-card rounded-xl border p-4 text-sm">No saved activity events are available for your current role.</p>}
            {history.hasMore && <button type="button" disabled={moreLoading} onClick={loadMore} className="mt-4 min-h-11 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold dark:border-slate-700 dark:bg-slate-800">{moreLoading ? "Loading..." : "Load earlier activity"}</button>}
          </section>
        </>}
        <p className="mt-7 text-xs leading-6 text-slate-500 dark:text-slate-400">All history comes from existing saved counters and activity events. Older activity may not have individual event records. Stored completion dates are not reconstructed. Reading-time progress is separate from assessment completion.</p>
      </>}
    </div>
  );
}
export default function HistoryPage() { return <AuthGuard><HistoryDashboard /></AuthGuard>; }
