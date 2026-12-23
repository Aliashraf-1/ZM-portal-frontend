"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Activity, BadgeCheck, BookOpenCheck, Clock3, RefreshCw, UsersRound } from "lucide-react";
import { getAdminTrainingAnalytics } from "@/lib/content";

function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds || 0)));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function eventLabel(type) {
  if (type === "test_started") return "Started a test";
  if (type === "test_submitted") return "Submitted a test";
  return "Training time recorded";
}

export default function TrainingAnalyticsPage() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  async function load(isRefresh = false) {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    try { setAnalytics(await getAdminTrainingAnalytics()); }
    catch (requestError) { setError(requestError.message || "Could not load training analytics."); }
    finally { setLoading(false); setRefreshing(false); }
  }

  useEffect(() => {
    let active = true;
    getAdminTrainingAnalytics().then((data) => { if (active) setAnalytics(data); })
      .catch((requestError) => { if (active) setError(requestError.message || "Could not load training analytics."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const summary = analytics?.summary || {};
  const cards = [
    { title: "Learners", value: summary.learnerCount ?? "—", note: `${summary.activeLearners30d ?? 0} active in the last 30 days`, icon: UsersRound },
    { title: "Training time", value: analytics ? formatDuration(summary.totalTrainingSeconds) : "—", note: `${summary.totalTrainingSeconds ?? 0} credited seconds`, icon: Clock3 },
    { title: "Modules completed", value: summary.completedModules ?? "—", note: "Completion records across learners", icon: BookOpenCheck },
    { title: "Test results", value: summary.testAttempts ?? "—", note: summary.testPassRate === null || summary.testPassRate === undefined ? "No submitted attempts yet" : `${summary.testPassRate}% pass rate · ${summary.averageTestScore ?? 0}% average`, icon: BadgeCheck },
  ];

  return <div className="min-w-0 space-y-6">
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Learner activity</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">Training analytics</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">Progress time, module completion, assessment outcomes, and recent learner activity. Admin accounts are excluded from learner totals.</p></div>
      <button type="button" onClick={() => load(true)} disabled={loading || refreshing} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-blue-100 bg-white px-4 py-2.5 text-sm font-bold text-blue-700 disabled:opacity-50"><RefreshCw size={15} className={refreshing ? "animate-spin" : ""} /> Refresh</button>
    </header>
    {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</div>}
    {loading && !analytics ? <div className="rounded-2xl border border-white/80 bg-white/70 p-8 text-sm text-slate-500">Loading analytics…</div> : <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map((card) => { const Icon = card.icon; return <article key={card.title} className="rounded-2xl border border-white/80 bg-white/85 p-4 shadow-lg shadow-blue-950/5 sm:p-5"><div className="flex items-center justify-between gap-3"><p className="text-sm font-semibold text-slate-500">{card.title}</p><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Icon size={19} /></span></div><p className="mt-4 text-2xl font-black text-slate-950">{card.value}</p><p className="mt-1 text-xs leading-5 text-slate-500">{card.note}</p></article>; })}</div>

      <section className="overflow-hidden rounded-2xl border border-white/80 bg-white/85 shadow-lg shadow-blue-950/5">
        <div className="border-b border-slate-100 p-4 sm:p-5"><h3 className="font-extrabold text-slate-900">Course performance</h3><p className="mt-1 text-xs text-slate-500">Attempt and completion counts are totals, not unique learners.</p></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Training module</th><th className="px-4 py-3">Learners</th><th className="px-4 py-3">Time logged</th><th className="px-4 py-3">Completions</th><th className="px-4 py-3">Attempts</th><th className="px-4 py-3">Avg. score</th><th className="px-4 py-3">Passed</th></tr></thead><tbody className="divide-y divide-slate-100">{(analytics?.courses || []).map((course) => <tr key={course.id} className="text-slate-700"><td className="px-4 py-3"><span className="font-bold text-slate-900">{course.title}</span>{!course.isActive && <span className="ml-2 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-500">Inactive</span>}</td><td className="px-4 py-3">{course.learnerCount}</td><td className="px-4 py-3">{formatDuration(course.totalSeconds)}</td><td className="px-4 py-3">{course.completionCount}</td><td className="px-4 py-3">{course.attemptCount}</td><td className="px-4 py-3">{course.averageScore === null ? "—" : `${course.averageScore}%`}</td><td className="px-4 py-3">{course.passedAttempts}</td></tr>)}{!analytics?.courses?.length && <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">No training data is available yet.</td></tr>}</tbody></table></div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-white/80 bg-white/85 shadow-lg shadow-blue-950/5">
        <div className="flex items-center gap-2 border-b border-slate-100 p-4 sm:p-5"><Activity size={18} className="text-cyan-700" /><div><h3 className="font-extrabold text-slate-900">Recent activity</h3><p className="mt-1 text-xs text-slate-500">Latest credited time and test activity (up to 100 records).</p></div></div>
        <div className="divide-y divide-slate-100">{(analytics?.recentActivity || []).map((event) => <article key={event.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">{event.user?.name || "Learner"} <span className="font-normal text-slate-500">{eventLabel(event.type)}</span></p><p className="mt-1 truncate text-xs text-slate-500">{event.course?.title || "Training"}{event.resource?.title ? ` · ${event.resource.title}` : ""}{event.section ? ` · ${event.section}` : ""}{event.clientSeconds ? ` · Requested ${event.clientSeconds}s` : ""}</p></div><div className="flex shrink-0 items-center gap-3 text-xs text-slate-500"><span className="font-bold text-blue-700">{event.secondsCredited ? `+${event.secondsCredited}s` : "Test event"}</span><time>{formatDate(event.createdAt)}</time></div></article>)}{!analytics?.recentActivity?.length && <p className="px-4 py-8 text-center text-sm text-slate-500">No recent activity recorded.</p>}</div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-white/80 bg-white/85 shadow-lg shadow-blue-950/5">
        <div className="border-b border-slate-100 p-4 sm:p-5"><h3 className="font-extrabold text-slate-900">Learner overview</h3><p className="mt-1 text-xs text-slate-500">Most recently joined 500 learners; includes each learner’s total credited time and latest recorded activity.</p></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Learner</th><th className="px-4 py-3">Joined</th><th className="px-4 py-3">Training time</th><th className="px-4 py-3">Modules completed</th><th className="px-4 py-3">Last activity</th></tr></thead><tbody className="divide-y divide-slate-100">{(analytics?.learners || []).map((learner) => <tr key={learner.id} className="text-slate-700"><td className="px-4 py-3"><span className="block font-bold text-slate-900">{learner.name}</span><span className="text-xs text-slate-500">{learner.email}</span></td><td className="px-4 py-3">{formatDate(learner.createdAt)}</td><td className="px-4 py-3">{formatDuration(learner.totalTrainingSeconds)}</td><td className="px-4 py-3">{learner.completedModules}</td><td className="px-4 py-3">{formatDate(learner.lastActivityAt)}</td></tr>)}{!analytics?.learners?.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">No learners found.</td></tr>}</tbody></table></div>
      </section>
      <p className="text-xs leading-5 text-slate-400">Activity data reflects events recorded by this training portal. It may not include time spent on external resources outside the authenticated training page. <Link href="/admin/trainings" className="font-bold text-blue-700 hover:underline">Manage training content</Link>.</p>
    </>}
  </div>;
}
