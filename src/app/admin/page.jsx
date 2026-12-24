"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BadgeCheck,
  BookOpenCheck,
  ClipboardList,
  Clock3,
  GraduationCap,
  RefreshCw,
  UsersRound,
} from "lucide-react";
import { apiRequest } from "@/lib/api";
import { getAdminTrainingAnalytics } from "@/lib/content";

const CHART_COLORS = {
  primary: "#2563eb",
  passed: "#059669",
  notPassed: "#f59e0b",
  grid: "#e2e8f0",
  text: "#64748b",
};

function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds || 0)));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

function formatChartDuration(seconds) {
  const total = Math.max(0, Number(seconds || 0));
  if (total >= 3600) return `${(total / 3600).toFixed(total >= 36000 ? 0 : 1)}h`;
  return `${Math.round(total / 60)}m`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function eventLabel(type) {
  if (type === "test_started") return "started a test";
  if (type === "test_submitted") return "submitted a test";
  return "recorded training activity";
}

function MetricCard({ title, value, note, icon: Icon }) {
  return (
    <article className="rounded-2xl border border-white/80 bg-white/85 p-4 shadow-lg shadow-blue-950/5 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-500">{title}</p>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Icon size={19} /></span>
      </div>
      <p className="mt-4 text-2xl font-black text-slate-950">{value}</p>
      <p className="mt-1 text-xs leading-5 text-slate-500">{note}</p>
    </article>
  );
}

function ChartCard({ title, note, children }) {
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border border-white/80 bg-white/85 p-4 shadow-lg shadow-blue-950/5 sm:p-5">
      <h3 className="font-extrabold text-slate-900">{title}</h3>
      <p className="mt-1 text-xs leading-5 text-slate-500">{note}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function CourseTimeChart({ courses }) {
  if (!courses.length) return <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">No course activity is available yet.</p>;

  const width = 760;
  const height = 270;
  const left = 58;
  const right = 16;
  const top = 18;
  const bottom = 54;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxSeconds = Math.max(3600, ...courses.map((course) => Number(course.totalSeconds || 0)));
  const groupWidth = plotWidth / courses.length;
  const barWidth = Math.min(42, groupWidth * 0.48);

  return (
    <div className="overflow-x-auto" role="img" aria-label="Credited training time by module">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto min-w-[620px] w-full" aria-hidden="true">
        <title>Credited training time by module</title>
        {[0, 1, 2, 3, 4].map((tick) => {
          const ratio = tick / 4;
          const y = top + plotHeight * (1 - ratio);
          return (
            <g key={tick}>
              <line x1={left} y1={y} x2={width - right} y2={y} stroke={CHART_COLORS.grid} strokeWidth="1" />
              <text x={left - 8} y={y + 4} textAnchor="end" fill={CHART_COLORS.text} fontSize="10">{formatChartDuration(maxSeconds * ratio)}</text>
            </g>
          );
        })}
        {courses.map((course, index) => {
          const seconds = Math.max(0, Number(course.totalSeconds || 0));
          const barHeight = (seconds / maxSeconds) * plotHeight;
          const x = left + groupWidth * index + (groupWidth - barWidth) / 2;
          const y = top + plotHeight - barHeight;
          const label = String(course.title || "Module");
          return (
            <g key={course.id}>
              <rect x={x} y={y} width={barWidth} height={barHeight} rx="5" fill={CHART_COLORS.primary}>
                <title>{`${label}: ${formatDuration(seconds)}`}</title>
              </rect>
              <text x={x + barWidth / 2} y={height - 25} textAnchor="middle" fill={CHART_COLORS.text} fontSize="10">
                {label.length > 12 ? `${label.slice(0, 11)}…` : label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function TestOutcomeChart({ courses }) {
  const data = courses.filter((course) => Number(course.attemptCount || 0) > 0);
  if (!data.length) return <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">No submitted test attempts are available yet.</p>;

  const width = 760;
  const height = 270;
  const left = 48;
  const right = 16;
  const top = 18;
  const bottom = 54;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxAttempts = Math.max(1, ...data.map((course) => Number(course.attemptCount || 0)));
  const groupWidth = plotWidth / data.length;
  const barWidth = Math.min(24, groupWidth * 0.25);
  const gap = Math.min(8, groupWidth * 0.08);

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold text-slate-600" aria-label="Chart legend">
        <span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />Passed</span>
        <span className="inline-flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-sm bg-amber-500" />Not passed</span>
      </div>
      <div className="overflow-x-auto" role="img" aria-label="Submitted test outcomes by module">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-auto min-w-[620px] w-full" aria-hidden="true">
          <title>Submitted test outcomes by module</title>
          {[0, 1, 2, 3, 4].map((tick) => {
            const ratio = tick / 4;
            const y = top + plotHeight * (1 - ratio);
            return (
              <g key={tick}>
                <line x1={left} y1={y} x2={width - right} y2={y} stroke={CHART_COLORS.grid} strokeWidth="1" />
                <text x={left - 8} y={y + 4} textAnchor="end" fill={CHART_COLORS.text} fontSize="10">{Math.round(maxAttempts * ratio)}</text>
              </g>
            );
          })}
          {data.map((course, index) => {
            const attempts = Math.max(0, Number(course.attemptCount || 0));
            const passed = Math.min(attempts, Math.max(0, Number(course.passedAttempts || 0)));
            const notPassed = Math.max(0, attempts - passed);
            const center = left + groupWidth * (index + 0.5);
            const passedHeight = (passed / maxAttempts) * plotHeight;
            const notPassedHeight = (notPassed / maxAttempts) * plotHeight;
            const passedX = center - barWidth - gap / 2;
            const notPassedX = center + gap / 2;
            const label = String(course.title || "Module");
            return (
              <g key={course.id}>
                <rect x={passedX} y={top + plotHeight - passedHeight} width={barWidth} height={passedHeight} rx="4" fill={CHART_COLORS.passed}>
                  <title>{`${label}: ${passed} passed`}</title>
                </rect>
                <rect x={notPassedX} y={top + plotHeight - notPassedHeight} width={barWidth} height={notPassedHeight} rx="4" fill={CHART_COLORS.notPassed}>
                  <title>{`${label}: ${notPassed} not passed`}</title>
                </rect>
                <text x={center} y={height - 25} textAnchor="middle" fill={CHART_COLORS.text} fontSize="10">
                  {label.length > 12 ? `${label.slice(0, 11)}…` : label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [dashboardError, setDashboardError] = useState("");
  const [analytics, setAnalytics] = useState(null);
  const [analyticsError, setAnalyticsError] = useState("");
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest("admin/dashboard")
      .then((data) => { if (active) setStats(data); })
      .catch((requestError) => { if (active) setDashboardError(requestError.message); });
    getAdminTrainingAnalytics()
      .then((data) => { if (active) setAnalytics(data); })
      .catch((requestError) => { if (active) setAnalyticsError(requestError.message || "Could not load training analytics."); })
      .finally(() => { if (active) setAnalyticsLoading(false); });
    return () => { active = false; };
  }, []);

  async function refreshAnalytics() {
    setRefreshing(true);
    setAnalyticsError("");
    try {
      setAnalytics(await getAdminTrainingAnalytics());
    } catch (requestError) {
      setAnalyticsError(requestError.message || "Could not refresh training analytics.");
    } finally {
      setRefreshing(false);
    }
  }

  const summary = analytics?.summary || {};
  const cards = [
    { title: "Total users", value: stats?.totalUsers ?? "—", note: "Accounts stored in MySQL", icon: UsersRound },
    { title: "Training modules", value: stats?.totalTrainings ?? "—", note: "Active training courses", icon: GraduationCap },
    { title: "Time logged", value: stats ? formatDuration(stats.totalTrainingSeconds) : "—", note: `${stats?.totalTrainingSeconds ?? 0} seconds across all users`, icon: Clock3 },
    { title: "Applications", value: stats?.totalApplications ?? "—", note: "Test and no-test submissions", icon: ClipboardList },
  ];
  const analyticCards = [
    { title: "Learners", value: summary.learnerCount ?? "—", note: `${summary.activeLearners30d ?? 0} active in the last 30 days`, icon: UsersRound },
    { title: "Credited learning time", value: analytics ? formatDuration(summary.totalTrainingSeconds) : "—", note: `${summary.totalTrainingSeconds ?? 0} seconds recorded`, icon: Clock3 },
    { title: "Modules completed", value: summary.completedModules ?? "—", note: "Completed course records", icon: BookOpenCheck },
    { title: "Test pass rate", value: summary.testPassRate === null || summary.testPassRate === undefined ? "—" : `${summary.testPassRate}%`, note: `${summary.testAttempts ?? 0} submitted attempts`, icon: BadgeCheck },
  ];

  return (
    <div className="min-w-0">
      <div className="mb-6"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Dashboard</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">Portal snapshot</h2></div>
      {dashboardError && <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{dashboardError}</div>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map((card) => <MetricCard key={card.title} {...card} />)}</div>

      <div className="mt-7 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Link href="/admin/trainings" className="group rounded-3xl border border-blue-100 bg-gradient-to-br from-white to-blue-50/70 p-6 shadow-lg shadow-blue-950/5 transition hover:-translate-y-0.5 hover:shadow-xl"><Activity size={23} className="text-blue-700" /><h3 className="mt-3 text-lg font-extrabold text-slate-900 group-hover:text-blue-700">Manage training content</h3><p className="mt-2 text-sm leading-6 text-slate-600">Edit course sections and time limits; add and reorder videos, PDF documents, images, and project content; manage assessments.</p><span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-blue-700">Open training manager <ArrowUpRight size={15} /></span></Link>
        <Link href="/admin/users" className="group rounded-3xl border border-cyan-100 bg-gradient-to-br from-white to-cyan-50/60 p-6 shadow-lg shadow-blue-950/5 transition hover:-translate-y-0.5 hover:shadow-xl"><UsersRound size={23} className="text-cyan-700" /><h3 className="mt-3 text-lg font-extrabold text-slate-900 group-hover:text-cyan-700">Review applicants and users</h3><p className="mt-2 text-sm leading-6 text-slate-600">Review assessment choices, submitted results, and recorded training time.</p><span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-cyan-700">View applicants <ArrowUpRight size={15} /></span></Link>
        <a href="#training-analytics" className="group rounded-3xl border border-indigo-100 bg-gradient-to-br from-white to-indigo-50/60 p-6 shadow-lg shadow-blue-950/5 transition hover:-translate-y-0.5 hover:shadow-xl"><Activity size={23} className="text-indigo-700" /><h3 className="mt-3 text-lg font-extrabold text-slate-900 group-hover:text-indigo-700">Training analytics</h3><p className="mt-2 text-sm leading-6 text-slate-600">View credited learning time, module progress, assessment outcomes, and recent learner activity.</p><span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-indigo-700">View analytics <ArrowUpRight size={15} /></span></a>
      </div>

      <section id="training-analytics" className="mt-8 scroll-mt-24 space-y-5">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Learner activity</p><h3 className="mt-1 text-xl font-black tracking-tight text-slate-950">Training analytics</h3><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">Module totals, recorded activity, and test outcomes from the current Laravel analytics endpoint.</p></div>
          <button type="button" onClick={refreshAnalytics} disabled={analyticsLoading || refreshing} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-blue-100 bg-white px-4 py-2.5 text-sm font-bold text-blue-700 disabled:opacity-50"><RefreshCw size={15} className={refreshing ? "animate-spin" : ""} /> Refresh analytics</button>
        </header>
        {analyticsError && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{analyticsError}</div>}
        {analyticsLoading && !analytics ? <div className="rounded-2xl border border-white/80 bg-white/70 p-8 text-sm text-slate-500">Loading analytics…</div> : <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{analyticCards.map((card) => <MetricCard key={card.title} {...card} />)}</div>
          <div className="grid gap-4 xl:grid-cols-2">
            <ChartCard title="Credited learning time by module" note="Bars show total course and section time recorded for each module."><CourseTimeChart courses={analytics?.courses || []} /></ChartCard>
            <ChartCard title="Assessment outcomes by module" note="Passed attempts compared with submitted attempts that did not pass. A learner may contribute multiple attempts."><TestOutcomeChart courses={analytics?.courses || []} /></ChartCard>
          </div>
          <section className="overflow-hidden rounded-2xl border border-white/80 bg-white/85 shadow-lg shadow-blue-950/5">
            <div className="border-b border-slate-100 p-4 sm:p-5"><h4 className="font-extrabold text-slate-900">Course performance</h4><p className="mt-1 text-xs text-slate-500">Attempt and completion counts are totals, not unique learners.</p></div>
            <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Module</th><th className="px-4 py-3">Learners</th><th className="px-4 py-3">Time</th><th className="px-4 py-3">Completions</th><th className="px-4 py-3">Attempts</th><th className="px-4 py-3">Avg. score</th><th className="px-4 py-3">Passed</th></tr></thead><tbody className="divide-y divide-slate-100">{(analytics?.courses || []).map((course) => <tr key={course.id} className="text-slate-700"><td className="px-4 py-3"><span className="font-bold text-slate-900">{course.title}</span>{!course.isActive && <span className="ml-2 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-500">Inactive</span>}</td><td className="px-4 py-3">{course.learnerCount}</td><td className="px-4 py-3">{formatDuration(course.totalSeconds)}</td><td className="px-4 py-3">{course.completionCount}</td><td className="px-4 py-3">{course.attemptCount}</td><td className="px-4 py-3">{course.averageScore === null ? "—" : `${course.averageScore}%`}</td><td className="px-4 py-3">{course.passedAttempts}</td></tr>)}{!analytics?.courses?.length && <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">No training data is available yet.</td></tr>}</tbody></table></div>
          </section>
          <section className="overflow-hidden rounded-2xl border border-white/80 bg-white/85 shadow-lg shadow-blue-950/5">
            <div className="flex items-center gap-2 border-b border-slate-100 p-4 sm:p-5"><Activity size={18} className="text-cyan-700" /><div><h4 className="font-extrabold text-slate-900">Recent activity</h4><p className="mt-1 text-xs text-slate-500">Latest credited time and test events, up to 100 records.</p></div></div>
            <div className="divide-y divide-slate-100">{(analytics?.recentActivity || []).map((event) => <article key={event.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">{event.user?.name || "Learner"} <span className="font-normal text-slate-500">{eventLabel(event.type)}</span></p><p className="mt-1 truncate text-xs text-slate-500">{event.course?.title || "Training"}{event.resource?.title ? ` · ${event.resource.title}` : ""}{event.section ? ` · ${event.section}` : ""}{event.clientSeconds ? ` · Requested ${event.clientSeconds}s` : ""}</p></div><div className="flex shrink-0 items-center gap-3 text-xs text-slate-500"><span className="font-bold text-blue-700">{event.secondsCredited ? `+${event.secondsCredited}s` : "Test event"}</span><time>{formatDate(event.createdAt)}</time></div></article>)}{!analytics?.recentActivity?.length && <p className="px-4 py-8 text-center text-sm text-slate-500">No recent activity recorded.</p>}</div>
          </section>
          <details className="overflow-hidden rounded-2xl border border-white/80 bg-white/85 shadow-lg shadow-blue-950/5">
            <summary className="cursor-pointer p-4 font-extrabold text-slate-900 sm:p-5">Learner overview (most recent 500)</summary>
            <div className="overflow-x-auto border-t border-slate-100"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Learner</th><th className="px-4 py-3">Joined</th><th className="px-4 py-3">Training time</th><th className="px-4 py-3">Modules completed</th><th className="px-4 py-3">Last activity</th></tr></thead><tbody className="divide-y divide-slate-100">{(analytics?.learners || []).map((learner) => <tr key={learner.id} className="text-slate-700"><td className="px-4 py-3"><span className="block font-bold text-slate-900">{learner.name}</span><span className="text-xs text-slate-500">{learner.email}</span></td><td className="px-4 py-3">{formatDate(learner.createdAt)}</td><td className="px-4 py-3">{formatDuration(learner.totalTrainingSeconds)}</td><td className="px-4 py-3">{learner.completedModules}</td><td className="px-4 py-3">{formatDate(learner.lastActivityAt)}</td></tr>)}{!analytics?.learners?.length && <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">No learners found.</td></tr>}</tbody></table></div>
          </details>
          <p className="text-xs leading-5 text-slate-400">Activity reflects events recorded by the portal and may not include time spent on external resources outside the authenticated training page. Admin-only access is enforced by the Laravel API.</p>
        </>}
      </section>
      <p className="mt-7 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-xs leading-5 text-amber-900"><strong>Security:</strong> This admin area is protected by Laravel Sanctum and the server-side admin role. Change the seeded admin password before exposing the API outside your local XAMPP setup.</p>
    </div>
  );
}
