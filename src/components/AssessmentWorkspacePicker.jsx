"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ClipboardList, Sparkles } from "lucide-react";
import { getAdminModules } from "@/lib/content";
import { getApiToken } from "@/lib/api";

export default function AssessmentWorkspacePicker({ ai = false }) {
  const [modules,setModules] = useState(null);
  const [error,setError] = useState("");
  const [retry,setRetry] = useState(0);
  const [selected,setSelected] = useState("");
  useEffect(() => {
    let live = true;
    const token = getApiToken();
    getAdminModules().then((items) => {
      if (!live || token !== getApiToken()) return;
      setModules(items);
      setError("");
    }).catch((cause) => { if (live && token === getApiToken()) setError(cause.message || "Unable to load training modules."); });
    return () => { live = false; };
  },[retry]);
  return <div className="space-y-5">
    <header className="zd-section-card rounded-2xl border p-5 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-widest text-blue-700">Assessment management</p>
      <h2 className="mt-2 text-2xl font-extrabold">{ai ? "AI test generation" : "Create & manage assessments"}</h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Select the training associated with your assessment. Manual questions, AI generation, publishing and learner reviews all use the same saved assessments as the training editor.</p>
    </header>
    <section className="zd-section-card rounded-2xl border p-5 sm:p-7">
      <label className="block text-sm font-bold" htmlFor="assessment-module">Associated training module</label>
      <select id="assessment-module" className="mt-2 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm" value={selected} onChange={(e)=>setSelected(e.target.value)} disabled={!modules || Boolean(error)}>
        <option value="">Choose a module</option>
        {modules?.map((module)=><option key={module.id} value={module.id}>{module.title}{module.is_active === false ? " (inactive)" : ""}</option>)}
      </select>
      {!modules&&!error&&<p role="status" className="mt-3 text-sm text-slate-500">Loading training modules…</p>}
      {error&&<div role="alert" className="mt-3 rounded-xl border border-amber-200 p-3 text-sm">{error} <button type="button" className="font-bold underline" onClick={()=>{setError("");setRetry(v=>v+1);}}>Retry</button></div>}
      {modules?.length===0&&!error&&<p className="mt-3 text-sm text-slate-500">No training modules are configured.</p>}
      {selected&&modules?.some(item=>String(item.id)===selected)&&!error&&<div className="mt-4 flex flex-wrap gap-3">
        <Link href={"/admin/assessments/"+selected} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-800 px-4 py-2 text-sm font-bold text-white"><ClipboardList size={18}/> Manual assessments & results</Link>
        <Link href={"/admin/assessments/"+selected+"/ai"} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-blue-200 px-4 py-2 text-sm font-bold text-blue-700"><Sparkles size={18}/> Generate with AI</Link>
      </div>}
    </section>
    <Link href="/admin/users#results" className="text-sm font-bold text-blue-700 underline">Review individual learner history and progress</Link>
  </div>;
}
