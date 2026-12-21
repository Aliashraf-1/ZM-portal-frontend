"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, ClipboardCheck, Clock3, FileX2, Mail, Phone, UserRound } from "lucide-react";
import { getApplications } from "@/lib/applications";

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value || "—") : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function formatTime(seconds) {
  const total = Math.floor(Number(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export default function AdminApplicationsPage() {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const refresh = () => getApplications().then((items) => { if (active) setApplications(items); }).catch((requestError) => { if (active) setError(requestError.message); }).finally(() => { if (active) setLoading(false); });
    refresh();
    window.addEventListener("zd:applications-change", refresh);
    return () => { active = false; window.removeEventListener("zd:applications-change", refresh); };
  }, []);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Candidate inbox</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">Applications</h2></div><span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">{applications.length} total</span></div>
      {error && <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</div>}
      {loading ? <div className="rounded-2xl bg-white/70 p-10 text-center text-sm text-slate-500">Loading applications…</div> : applications.length ? <div className="space-y-3">{applications.map((application) => <article key={application.id} className="rounded-3xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 sm:p-6"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-400">{formatDate(application.submittedAt)}</p><h3 className="mt-1 flex items-center gap-2 text-lg font-extrabold text-slate-900"><UserRound size={18} className="text-blue-700" />{application.name}</h3><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600"><a className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline" href={`mailto:${application.email}`}><Mail size={14} />{application.email}</a><a className="inline-flex items-center gap-1 hover:text-blue-700" href={`tel:${application.phone}`}><Phone size={14} />{application.phone}</a></div></div><span className="inline-flex w-fit rounded-full bg-cyan-50 px-3 py-1.5 text-xs font-bold text-cyan-800">{application.fieldTitle || application.field}</span></div><div className="mt-4 grid gap-2 rounded-2xl bg-slate-50 p-4 sm:grid-cols-3"><div className="flex items-center gap-2 text-sm"><span className="text-xs font-bold uppercase text-slate-400">Test</span>{application.testOption === "skip" ? <span className="inline-flex items-center gap-1 font-bold text-amber-700"><FileX2 size={15} /> Applied without test</span> : application.testStatus === "completed" ? <span className="inline-flex items-center gap-1 font-bold text-emerald-700"><BadgeCheck size={15} /> {application.testScore}% ({application.testTotal} questions)</span> : <span className="inline-flex items-center gap-1 font-bold text-blue-700"><ClipboardCheck size={15} /> {application.testStatus}</span>}</div><div className="flex items-center gap-2 text-sm"><Clock3 size={15} className="text-cyan-700" /><span className="font-bold text-slate-700">{formatTime(application.totalTrainingSeconds)}</span><span className="text-xs text-slate-500">total training time</span></div><div className="text-sm text-slate-500">Applicant account #{application.userId}</div></div>{application.message && <p className="mt-4 whitespace-pre-line rounded-2xl bg-white px-4 py-3 text-sm leading-6 text-slate-600 ring-1 ring-slate-100">{application.message}</p>}</article>)}</div> : <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center"><span className="text-3xl">📭</span><p className="mt-3 text-sm font-semibold text-slate-600">No applications have been submitted yet.</p></div>}
    </div>
  );
}
