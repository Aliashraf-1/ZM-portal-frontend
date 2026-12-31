"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Activity, ArrowUpRight, ClipboardList, Clock3, GraduationCap, UsersRound } from "lucide-react";
import { apiRequest } from "@/lib/api";

function formatDuration(seconds) {
  const total = Math.floor(Number(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("admin/dashboard").then((data) => { if (active) setStats(data); }).catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, []);

  const cards = [
    { title: "Total users", value: stats?.totalUsers ?? "—", note: "Accounts stored in MySQL", icon: UsersRound },
    { title: "Training modules", value: stats?.totalTrainings ?? "—", note: "Active training courses", icon: GraduationCap },
    { title: "Time logged", value: stats ? formatDuration(stats.totalTrainingSeconds) : "—", note: `${stats?.totalTrainingSeconds ?? 0} seconds across all users`, icon: Clock3 },
    { title: "Applications", value: stats?.totalApplications ?? "—", note: "Test and no-test submissions", icon: ClipboardList },
  ];

  return (
    <div>
      <div className="mb-6"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Dashboard</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">Portal snapshot</h2></div>
      {error && <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</div>}
      <div id="reports" className="grid scroll-mt-20 gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map((card) => { const Icon = card.icon; return <article key={card.title} className="rounded-3xl border border-white/80 bg-white/80 p-5 shadow-lg shadow-blue-950/5 backdrop-blur-sm"><div className="flex items-center justify-between"><span className="text-sm font-semibold text-slate-500">{card.title}</span><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Icon size={20} /></span></div><p className="mt-4 text-3xl font-black tracking-tight text-slate-950">{card.value}</p><p className="mt-1 text-xs leading-5 text-slate-500">{card.note}</p></article>; })}</div>
      {stats&&<section className="mt-7"><h3 className="mb-3 text-lg font-bold">Recorded learning and assessment activity</h3><p className="mb-3 text-xs text-slate-500">Recent means the last seven days. Activity is based only on saved portal records, not a live online-presence estimate.</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["Recently active accounts",stats.recentlyActiveUsers],["Recent registrations",stats.recentRegistrations],["Recent recorded sign-ins",stats.recentRecordedSignIns],["Recently learning",stats.recentLearners],["No recent activity recorded",stats.noRecentRecordedActivity],["Recent test submissions",stats.recentSubmissions],["Passed attempts",stats.passedAttempts],["Failed attempts",stats.failedAttempts],["Pending manual reviews",stats.pendingReviews],["Recorded module completions",stats.recordedModuleCompletions],["Average recorded score",stats.averageRecordedScore==null?"—":Number(stats.averageRecordedScore).toFixed(1)+"%"]].map(([label,value])=><article key={label} className="min-w-0 rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-700 dark:bg-slate-800"><p className="text-xs text-slate-500 dark:text-slate-300">{label}</p><p className="mt-2 text-xl font-bold">{value??"—"}</p></article>)}</div><div className="mt-4 rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-700 dark:bg-slate-800"><div className="flex flex-wrap justify-between gap-2"><h4 className="font-bold">Recent activity feed</h4><Link href="/notifications" className="text-sm font-semibold text-blue-700 dark:text-blue-300">Notification center</Link></div>{stats.recentActivity?.length?stats.recentActivity.map(event=><div key={event.id} className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-700"><p className="text-sm font-bold">{event.title}</p><p className="break-words text-sm text-slate-600 dark:text-slate-300">{event.message}</p>{event.actor_id&&<Link className="mt-1 inline-block text-xs font-semibold text-blue-700 dark:text-blue-300" href={"/admin/users?user="+event.actor_id}>View user</Link>}</div>):<p className="mt-2 text-sm text-slate-500">No new timeline events recorded.</p>}</div></section>}
      <div className="mt-7 grid gap-4 md:grid-cols-2"><Link href="/admin/trainings" className="group rounded-3xl border border-blue-100 bg-gradient-to-br from-white to-blue-50/70 p-6 shadow-lg shadow-blue-950/5 transition hover:-translate-y-0.5 hover:shadow-xl"><Activity size={23} className="text-blue-700" /><h3 className="mt-3 text-lg font-extrabold text-slate-900 group-hover:text-blue-700">Manage training content</h3><p className="mt-2 text-sm leading-6 text-slate-600">Edit course hero sections and time limits; add and reorder videos, PDF documents, images, and project sections; build assessments.</p><span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-blue-700">Open training manager <ArrowUpRight size={15} /></span></Link><Link href="/admin/users" className="group rounded-3xl border border-cyan-100 bg-gradient-to-br from-white to-cyan-50/60 p-6 shadow-lg shadow-blue-950/5 transition hover:-translate-y-0.5 hover:shadow-xl"><UsersRound size={23} className="text-cyan-700" /><h3 className="mt-3 text-lg font-extrabold text-slate-900 group-hover:text-cyan-700">Review applicants and users</h3><p className="mt-2 text-sm leading-6 text-slate-600">Review the test choice, submitted results, and total training time captured for each applicant.</p><span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-cyan-700">View applicants <ArrowUpRight size={15} /></span></Link></div>
      <p className="mt-7 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-xs leading-5 text-amber-900"><strong>Security:</strong> This admin area is protected by Laravel Sanctum and the server-side admin role. Change the seeded admin password before exposing the API outside your local XAMPP setup.</p>
    </div>
  );
}
