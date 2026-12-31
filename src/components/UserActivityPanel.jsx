"use client";

import { useEffect, useState } from "react";
import { apiRequest, getApiToken } from "@/lib/api";
import { notificationCategories, notificationDate } from "@/lib/notifications";

export default function UserActivityPanel({userId}) {
  const [activity,setActivity]=useState(null);
  const [mutes,setMutes]=useState([]);
  const [category,setCategory]=useState("all");
  const [duration,setDuration]=useState("day");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  useEffect(()=>{
    const token=getApiToken(),controller=new AbortController();
    const active=()=>!controller.signal.aborted&&token===getApiToken();
    Promise.all([apiRequest("admin/users/"+userId+"/activity",{auth:token,signal:controller.signal}),apiRequest("admin/users/"+userId+"/notification-mute",{auth:token,signal:controller.signal})]).then(([a,m])=>{
      if(active()){setActivity(a);setMutes(m.mutes||[]);}
    }).catch(cause=>{if(active())setError(cause.message);});
    return ()=>controller.abort();
  },[userId]);
  async function changeMute(next=duration,key=category) {
    if(busy)return;
    const token=getApiToken();setBusy(true);setError("");setNotice("");
    try {
      const result=await apiRequest("admin/users/"+userId+"/notification-mute",{auth:token,method:"PUT",body:{category:key,duration:next}});
      if(token===getApiToken()){setMutes(result.mutes||[]);setNotice(next==="none"?"Notification mute removed.":"Notification preference saved.");}
    }catch(cause){if(token===getApiToken())setError(cause.message);}
    finally{setBusy(false);}
  }
  async function more() {
    if(busy||!activity?.hasMore)return;
    const token=getApiToken();setBusy(true);
    try {
      const next=await apiRequest("admin/users/"+userId+"/activity?page="+(activity.page+1),{auth:token});
      if(token===getApiToken())setActivity(old=>({...next,items:[...old.items,...next.items]}));
    }catch(cause){if(token===getApiToken())setError(cause.message);}
    finally{setBusy(false);}
  }
  return <section className="mb-6 min-w-0 rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-700 dark:bg-slate-800/80" aria-label="User activity and notification controls">
    <h3 className="text-lg font-bold">Activity & notification preferences</h3>
    <p className="mt-1 text-xs text-slate-500">Muting affects only your future routine alerts. The learner's progress, history and other administrators are not affected.</p>
    {error&&<p role="status" className="mt-3 break-words rounded-lg border border-amber-200 p-3 text-sm">{error}</p>}
    {activity&&<>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">{[["First recorded login",activity.firstRecordedLogin],["Last recorded login",activity.lastRecordedLogin],["Last learning activity",activity.lastLearningActivity]].map(([label,value])=><div key={label} className="rounded-xl border p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 break-words text-sm font-bold">{notificationDate(value)}</p></div>)}</div>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 text-sm">Alert category<select className="mt-1 block min-h-11 w-full rounded-lg border bg-transparent p-2" value={category} onChange={event=>setCategory(event.target.value)}><option value="all">All routine alerts</option>{Object.entries(notificationCategories).filter(([key])=>key!=="system_error"&&key!=="announcement").map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
        <label className="min-w-0 flex-1 text-sm">Mute duration<select className="mt-1 block min-h-11 w-full rounded-lg border bg-transparent p-2" value={duration} onChange={event=>setDuration(event.target.value)}><option value="hour">1 hour</option><option value="day">24 hours</option><option value="week">7 days</option><option value="forever">Indefinitely</option></select></label>
        <button type="button" disabled={busy} onClick={()=>changeMute()} className="min-h-11 rounded-lg bg-blue-700 px-3 text-sm font-bold text-white disabled:opacity-50">Mute</button>
        <button type="button" disabled={busy} onClick={()=>changeMute("none")} className="min-h-11 rounded-lg border px-3 text-sm font-bold">Unmute category</button>
      </div>
      {notice&&<p role="status" className="mt-2 text-sm">{notice}</p>}
      {mutes.length>0&&<div className="mt-3 space-y-1">{mutes.map(m=><div key={m.category} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-700"><span>{m.category==="all"?"All routine alerts":notificationCategories[m.category]} · {m.muted_until?notificationDate(m.muted_until):"Indefinitely"}</span><button type="button" disabled={busy} onClick={()=>changeMute("none",m.category)} className="min-h-9 px-2 font-bold underline">Unmute</button></div>)}</div>}
      <h4 className="mt-5 font-bold">Recorded activity timeline</h4><p className="text-xs text-slate-500">Events collected since notification tracking was installed. Older learning records remain in the progress and results panels.</p>
      <div className="mt-3 max-h-96 space-y-2 overflow-y-auto">{activity.items?.length?activity.items.map(item=><article key={item.id} className="rounded-xl border p-3"><p className="font-semibold">{item.title}</p><p className="break-words text-sm">{item.message}</p><p className="text-xs text-slate-500">{notificationDate(item.created_at)}</p></article>):<p className="text-sm text-slate-500">No new timeline events recorded.</p>}</div>
      {activity.hasMore&&<button type="button" disabled={busy} onClick={more} className="mt-2 min-h-10 rounded-lg border px-4 text-sm">Load older events</button>}
    </>}
  </section>;
}
