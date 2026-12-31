"use client";
import { useEffect, useRef, useState } from "react";
import { apiRequest, getApiToken } from "@/lib/api";

export default function AssessmentResults({ testId }) {
  const [data,setData]=useState(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const request=useRef(0);
  useEffect(()=>()=>{request.current+=1;},[testId]);
  async function load(page=1) {
    const id=++request.current;
    const token=getApiToken();
    setBusy(true);setError("");
    try {
      const response=await apiRequest("admin/training-tests/"+encodeURIComponent(testId)+"/results?page="+page,{auth:token});
      if(!Array.isArray(response?.attempts))throw new Error("Assessment results returned an invalid response.");
      if(request.current===id&&getApiToken()===token)setData(response);
    } catch(cause){if(request.current===id&&getApiToken()===token)setError(cause.message||"Could not load saved results.");}
    finally{if(request.current===id&&getApiToken()===token)setBusy(false);}
  }
  return <section className="mt-4 space-y-3 rounded-2xl border border-slate-200 p-4" aria-label="Saved assessment results">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-bold">Assessment results</h4><p className="text-xs text-slate-500">Saved marks and statuses from existing attempts.</p></div><button type="button" onClick={()=>load()} disabled={busy} className="min-h-11 rounded-xl border border-blue-200 px-4 text-sm font-bold text-blue-700 disabled:opacity-50">{busy?"Loading…":"Load results"}</button></div>
    {error&&<p role="alert" className="text-sm text-rose-700">{error}</p>}
    {data?.attempts.length===0&&<p className="text-sm text-slate-500">No attempts on this page.</p>}
    {data?.attempts.map(attempt=><article key={attempt.id} className="zd-section-card rounded-xl border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><h5 className="font-bold break-words">{attempt.learner||"Learner"}</h5><span className="text-xs font-semibold capitalize">{String(attempt.status||"").replaceAll("_"," ")}</span></div><p className="mt-1 text-sm">Attempt {attempt.number} · {attempt.earned_points??"—"} / {attempt.total_points??"—"} marks{attempt.score!=null?" · "+attempt.score+"%":""}{attempt.status==="completed"?(attempt.passed?" · Passed":" · Not passed"):""}</p>{attempt.submitted_at&&<p className="mt-1 text-xs text-slate-500">{new Date(attempt.submitted_at).toLocaleString()}</p>}</article>)}
    {data&&<div className="flex items-center gap-2"><button type="button" disabled={busy||Number(data.page)<=1} onClick={()=>load(Number(data.page)-1)} className="min-h-11 rounded-lg border border-slate-200 px-3 text-sm disabled:opacity-40">Previous</button><span className="text-xs">Page {data.page}</span><button type="button" disabled={busy||!data.has_more} onClick={()=>load(Number(data.page)+1)} className="min-h-11 rounded-lg border border-slate-200 px-3 text-sm disabled:opacity-40">Next</button></div>}
  </section>;
}
