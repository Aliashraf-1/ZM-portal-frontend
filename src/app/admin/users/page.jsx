"use client";

import { useEffect, useState } from "react";
import { Clock3, ShieldCheck, UserRound } from "lucide-react";
import { getAllUsers } from "@/lib/auth";

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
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

  useEffect(() => {
    let active = true;
    getAllUsers().then((items) => { if (active) setUsers(items); }).catch((requestError) => { if (active) setError(requestError.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div>
      <div className="mb-6"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Accounts</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">Users</h2><p className="mt-2 text-sm text-slate-500">User records and training totals are returned from Laravel/MySQL.</p></div>
      {error && <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</div>}
      {loading ? <div className="rounded-2xl bg-white/70 p-10 text-center text-sm text-slate-500">Loading users…</div> : users.length ? <div className="overflow-hidden rounded-3xl border border-white/80 bg-white/80 shadow-lg shadow-blue-950/5"><div className="hidden grid-cols-[1.2fr_1.5fr_0.7fr_1fr_1fr] gap-4 border-b border-slate-100 bg-slate-50/80 px-5 py-3 text-xs font-bold uppercase tracking-wide text-slate-500 md:grid"><span>Name</span><span>Email</span><span>Role</span><span>Joined</span><span>Training time</span></div><div className="divide-y divide-slate-100">{users.map((user) => <div key={user.id} className="grid gap-2 px-5 py-4 md:grid-cols-[1.2fr_1.5fr_0.7fr_1fr_1fr] md:items-center md:gap-4"><div className="flex items-center gap-2 font-bold text-slate-900"><UserRound size={16} className="text-blue-700" /> {user.name}</div><div className="break-all text-sm text-slate-600">{user.email}</div><div><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${user.role === "admin" ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-600"}`}>{user.role === "admin" && <ShieldCheck size={13} />}{user.role}</span></div><div className="text-sm text-slate-500">{formatDate(user.createdAt)}</div><div className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700"><Clock3 size={14} className="text-cyan-700" /> {formatTime(user.totalTrainingSeconds)}</div></div>)}</div></div> : <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center text-sm text-slate-500">No user records returned.</div>}
    </div>
  );
}
