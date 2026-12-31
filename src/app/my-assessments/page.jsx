"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import { getTrainingCourses } from "@/lib/content";
import { getApiToken } from "@/lib/api";

function MyAssessments() {
  const [courses,setCourses]=useState(null);
  const [error,setError]=useState("");
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let live=true; const token=getApiToken();
    getTrainingCourses().then((items)=>{if(live&&getApiToken()===token){setCourses(items);setError("");}}).catch((cause)=>{if(live&&getApiToken()===token)setError(cause.message||"Unable to load your training.");});
    return ()=>{live=false;};
  },[retry]);
  return <section className="mx-auto max-w-4xl space-y-4 px-4 py-8 sm:px-6">
    <div className="zd-section-card rounded-2xl border p-6"><p className="text-xs font-bold uppercase tracking-widest text-blue-700">Learning</p><h1 className="mt-2 text-2xl font-extrabold">My assessments</h1><p className="mt-2 text-sm text-slate-500">Open your assigned training to access its module, section and resource assessments. Required learning time and permissions remain enforced by the server.</p><Link href="/history#assessment-history" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-blue-800 px-4 text-sm font-bold text-white">View saved results</Link></div>
    {error&&<p role="alert" className="zd-section-card rounded-xl border p-4 text-sm">{error} <button type="button" onClick={()=>{setError("");setRetry(v=>v+1);}} className="font-bold underline">Retry</button></p>}
    {!courses&&!error&&<p role="status">Loading assigned training…</p>}
    {courses?.map(course=><article key={course.id} className="zd-section-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"><div className="min-w-0"><h2 className="font-bold break-words">{course.title}</h2><p className="text-xs text-slate-500">{course.isUnlocked===false?"Complete the previous learning requirements first.":"Assessments are available within this training when unlocked."}</p></div>{course.isUnlocked!==false&&<Link href={"/training/"+encodeURIComponent(course.slug)} className="min-h-11 rounded-xl border border-blue-200 px-4 py-3 text-sm font-bold text-blue-700">Open training</Link>}</article>)}
    {courses?.length===0&&!error&&<p>No training is assigned to your current role.</p>}
  </section>;
}
export default function Page(){return <AuthGuard><MyAssessments/></AuthGuard>;}
