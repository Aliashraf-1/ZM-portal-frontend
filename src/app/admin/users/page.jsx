"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock3, ShieldCheck, UserRound, CalendarDays, Layers3, ArrowLeft } from "lucide-react";
import { getAllUsers, getUserDetail } from "@/lib/auth";

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatTime(seconds) {
  const total = Math.floor(Number(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadUsers = useCallback(async () => {
    setError("");
    try {
      setUsers(await getAllUsers());
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const openDetail = async (user) => {
    setDetailLoading(true);
    setError("");
    try {
      const detail = await getUserDetail(user.id);
      setSelected(detail);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setDetailLoading(false);
    }
  };

  if (selected) {
    const { user, summary, modules, visits } = selected;
    return (
      <div className="min-w-0">
        <button type="button" onClick={() => setSelected(null)} className="mb-5 inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-4 py-2 text-sm font-semibold text-slate-600 hover:text-blue-700"><ArrowLeft size={15} /> Back to users</button>
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700"><UserRound size={22} /></span><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">User overview</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">{user.name}</h2><p className="mt-1 break-all text-sm text-slate-500">{user.email}</p></div></div>
          <span className={`inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-bold ${user.role === "admin" ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-600"}`}>{user.role === "admin" && <ShieldCheck size={13} />}{user.role}</span>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-lg shadow-blue-950/5 backdrop-blur"><p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-700"><Clock3 size={14} /> Total time</p><p className="mt-2 text-2xl font-black text-slate-900">{formatTime(summary.totalTrainingSeconds)}</p></div>
          <div className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-lg shadow-blue-950/5 backdrop-blur"><p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-700"><Layers3 size={14} /> Modules completed</p><p className="mt-2 text-2xl font-black text-slate-900">{summary.modulesCompleted} <span className="text-sm font-semibold text-slate-500">/ {summary.modulesTotal}</span></p></div>
          <div className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-lg shadow-blue-950/5 backdrop-blur"><p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-700"><CalendarDays size={14} /> Joined</p><p className="mt-2 text-2xl font-black text-slate-900">{formatDate(user.createdAt)}</p></div>
        </div>

        <h3 className="mb-3 text-lg font-black text-slate-950">Time per module</h3>
        <div className="mb-8 space-y-3">
          {modules.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-10 text-center text-sm text-slate-500">No training activity recorded for this user yet.</div>}
          {modules.map((module) => (
            <div key={module.id} className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-sm backdrop-blur">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0"><h4 className="truncate font-extrabold text-slate-900">{module.title}</h4><p className="text-xs text-slate-500">{module.slug} · target {module.estimatedMinutes} min</p></div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1.5 text-blue-700"><Clock3 size={12} /> {formatTime(module.seconds)}</span>
                  {module.completed ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1.5 text-emerald-700">Completed {formatDate(module.completedAt)}</span> : <span className="rounded-full bg-slate-100 px-3 py-1.5 text-slate-600">{module.testRequired && !module.testPassed ? "Test pending" : "In progress"}</span>}
                  {module.testRequired && <span className={`rounded-full px-3 py-1.5 ${module.testPassed ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{module.testPassed ? `Test ${module.testScore}%` : "Test not passed"}</span>}
                </div>
              </div>
              {/* Loading/completion bar for the module */}
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full ${module.completed ? "bg-emerald-500" : "bg-gradient-to-r from-blue-700 to-cyan-500"}`} style={{ width: `${Math.min(100, Math.round((module.seconds / (module.estimatedMinutes * 60)) * 100))}%` }} />
              </div>
              {module.documents?.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">Documents under this module</p>
                  <div className="space-y-2">
                    {module.documents.map((doc) => (
                      <div key={doc.id} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                        <span className="min-w-0 truncate font-semibold text-slate-700">{doc.title} <span className="text-xs text-slate-400">({doc.type})</span></span>
                        <span className="flex shrink-0 items-center gap-2 text-xs font-semibold">
                          <span className="text-blue-700">{formatTime(doc.seconds)}</span>
                          {doc.requiredMinutes > 0 && <span className="text-slate-400">/ {doc.requiredMinutes}m</span>}
                          {doc.completed ? <span className="text-emerald-700">✓</span> : <span className="text-slate-400">…</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        <h3 className="mb-3 text-lg font-black text-slate-950">Visit frequency</h3>
        <div className="space-y-3">
          {visits.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-10 text-center text-sm text-slate-500">No module visits recorded yet.</div>}
          {visits.map((visit) => (
            <div key={visit.moduleId} className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-sm backdrop-blur">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0"><h4 className="truncate font-extrabold text-slate-900">{visit.moduleTitle}</h4><p className="text-xs text-slate-500">{visit.moduleSlug}</p></div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700"><CalendarDays size={13} /> {visit.visitCount} visits</span>
              </div>
              <p className="mt-2 text-xs text-slate-500">First: {formatDateTime(visit.firstVisitAt)} · Last: {formatDateTime(visit.lastVisitAt)}</p>
              {visit.timestamps.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {visit.timestamps.slice(0, 12).map((ts, i) => <span key={i} className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600">{formatDateTime(ts)}</span>)}
                  {visit.timestamps.length > 12 && <span className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600">+{visit.timestamps.length - 12} more</span>}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Accounts</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">Users</h2><p className="mt-2 text-sm text-slate-500">Detailed training overview for each user. Click a user to see time spent, modules completed, and visit frequency.</p></div>
      {error && <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</div>}
      {loading ? <div className="rounded-2xl bg-white/70 p-10 text-center text-sm text-slate-500">Loading users…</div> : users.length ? <div className="overflow-hidden rounded-3xl border border-white/80 bg-white/80 shadow-lg shadow-blue-950/5">
        <div className="hidden grid-cols-[1.2fr_1.5fr_0.7fr_1fr_1fr_1fr] gap-4 border-b border-slate-100 bg-slate-50/80 px-5 py-3 text-xs font-bold uppercase tracking-wide text-slate-500 md:grid"><span>Name</span><span>Email</span><span>Role</span><span>Joined</span><span>Time</span><span>Modules</span></div>
        <div className="divide-y divide-slate-100">
          {users.map((user) => (
            <button key={user.id} type="button" onClick={() => openDetail(user)} className="grid w-full gap-2 px-5 py-4 text-left md:grid-cols-[1.2fr_1.5fr_0.7fr_1fr_1fr_1fr] md:items-center md:gap-4 hover:bg-blue-50/40">
              <div className="flex items-center gap-2 font-bold text-slate-900"><UserRound size={16} className="text-blue-700" /> {user.name}</div>
              <div className="break-all text-sm text-slate-600">{user.email}</div>
              <div><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${user.role === "admin" ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-600"}`}>{user.role === "admin" && <ShieldCheck size={13} />}{user.role}</span></div>
              <div className="text-sm text-slate-500">{formatDate(user.createdAt)}</div>
              <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Clock3 size={14} className="text-cyan-700" /> {formatTime(user.totalTrainingSeconds)}</div>
              <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Layers3 size={14} className="text-cyan-700" /> {user.modulesCompleted} / {user.modulesTotal}</div>
            </button>
          ))}
        </div>
      </div> : <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center text-sm text-slate-500">No user records returned.</div>}
      {detailLoading && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/40"><div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" /></div>}
    </div>
  );
}
