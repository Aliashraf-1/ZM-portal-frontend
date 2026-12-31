"use client";

import { useEffect, useRef, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import { NotificationItems } from "@/components/NotificationBell";
import { getCurrentUser, getAllUsers } from "@/lib/auth";
import { getAdminModules, getRoles, createSubmissionReference } from "@/lib/content";
import { apiRequest, getApiToken } from "@/lib/api";
import { notificationCategories, notificationDate, notifyChanged, useNotifications } from "@/lib/notifications";

const field="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600";
const primary="min-h-11 rounded-xl bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50";
const card="min-w-0 rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-slate-700 dark:bg-slate-800/80";

function Composer() {
  const [mode,setMode]=useState("selected");
  const [selected,setSelected]=useState([]);
  const [people,setPeople]=useState([]);
  const [roles,setRoles]=useState([]);
  const [modules,setModules]=useState([]);
  const [roleId,setRoleId]=useState("");
  const [moduleId,setModuleId]=useState("");
  const [related,setRelated]=useState("");
  const [title,setTitle]=useState("");
  const [message,setMessage]=useState("");
  const [priority,setPriority]=useState("normal");
  const [search,setSearch]=useState("");
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const [pending,setPending]=useState(null);
  const [sent,setSent]=useState(null);
  const inFlight=useRef(false);
  useEffect(()=>{
    const token=getApiToken();let active=true;
    const safe=()=>active&&getApiToken()===token;
    getAllUsers().then(data=>{if(safe())setPeople(data);}).catch(cause=>{if(safe())setError(cause.message);});
    getRoles().then(data=>{if(safe())setRoles(data);}).catch(()=>{});
    getAdminModules().then(data=>{if(safe())setModules(data);}).catch(()=>{});
    apiRequest("admin/notifications/sent",{auth:token}).then(data=>{if(safe())setSent(data);}).catch(()=>{});
    return()=>{active=false;};
  },[]);
  async function send(event) {
    event.preventDefault();
    if(inFlight.current)return;
    const token=getApiToken();inFlight.current=true;setBusy(true);setError("");setNotice("");
    let payload=pending;
    try {
      if(!payload){
        const selection={mode,...(mode==="selected"?{user_ids:selected}:{}),...(mode==="role"?{role_id:Number(roleId)}:{}),...(["module","incomplete"].includes(mode)?{module_id:Number(moduleId)}:{})};
        const preview=await apiRequest("admin/notifications/preview",{auth:token,method:"POST",body:selection});
        if(token!==getApiToken())return;
        if(!preview.recipientCount)throw new Error("No users match this selection.");
        if(!window.confirm("Send this notification to "+preview.recipientCount+" account(s)?"))return;
        payload={...selection,title:title.trim(),message:message.trim(),priority,related_module_id:related?Number(related):null,recipient_hash:preview.recipientHash,request_id:createSubmissionReference()};
        setPending(payload);
      }
      const result=await apiRequest("admin/notifications/send",{auth:token,method:"POST",body:payload,timeoutMs:90000});
      if(token!==getApiToken())return;
      setNotice("Notification saved for "+result.recipientCount+" recipient(s).");setPending(null);setTitle("");setMessage("");notifyChanged();
      apiRequest("admin/notifications/sent",{auth:token}).then(data=>{if(token===getApiToken())setSent(data);}).catch(()=>{});
    }catch(cause){if(token===getApiToken())setError(cause.message||"Could not send notification.");}
    finally{inFlight.current=false;setBusy(false);}
  }
  return <section className={card}><h2 className="text-lg font-bold">Send an announcement</h2><p className="mt-1 text-xs text-slate-500">Immediate in-app notifications. Preview recipients before sending.</p>
    {error&&<p role="status" className="mt-3 break-words rounded-lg border border-amber-200 p-3 text-sm">{error}</p>}
    {notice&&<p role="status" className="mt-3 text-sm font-semibold">{notice}</p>}
    {pending&&<p className="mt-3 rounded-lg border border-amber-200 p-3 text-xs">A send is not yet confirmed. Retry this exact notification reference to avoid duplicates. If recipients have changed, check sent history before creating a new message.</p>}
    <form onSubmit={send} className="mt-4 space-y-3"><fieldset disabled={busy||Boolean(pending)} className="space-y-3">
      <label className="block text-sm font-semibold">Recipients<select className={field} value={mode} onChange={e=>setMode(e.target.value)}><option value="selected">Individual / selected users</option><option value="all">All accounts</option><option value="role">Assigned training role</option><option value="module">Users eligible for a module</option><option value="incomplete">Users with incomplete module</option><option value="pending_review">Assessment pending manual review</option><option value="failed_attempt">Users with a failed attempt</option></select></label>
      {mode==="selected"&&<div><label className="block text-sm">Find users<input value={search} onChange={e=>setSearch(e.target.value)} className={field} placeholder="Name or email"/></label><div className="mt-2 max-h-52 overflow-y-auto rounded-xl border p-2">{people.filter(person=>(person.name+" "+person.email).toLowerCase().includes(search.toLowerCase())).map(person=><label key={person.id} className="flex min-h-10 items-center gap-2 break-words text-sm"><input type="checkbox" checked={selected.includes(person.id)} onChange={e=>setSelected(old=>e.target.checked?[...old,person.id]:old.filter(id=>id!==person.id))}/><span className="min-w-0">{person.name} · {person.email}</span></label>)}</div><p className="mt-1 text-xs">{selected.length} selected</p></div>}
      {mode==="role"&&<label className="block text-sm">Training role<select className={field} required value={roleId} onChange={e=>setRoleId(e.target.value)}><option value="">Choose role</option>{roles.map(role=><option value={role.id} key={role.id}>{role.name}</option>)}</select></label>}
      {["module","incomplete"].includes(mode)&&<label className="block text-sm">Training module<select className={field} required value={moduleId} onChange={e=>setModuleId(e.target.value)}><option value="">Choose module</option>{modules.map(module=><option value={module.id} key={module.id}>{module.title}</option>)}</select></label>}
      <label className="block text-sm">Title<input required maxLength={190} className={field} value={title} onChange={e=>setTitle(e.target.value)}/></label>
      <label className="block text-sm">Message<textarea required maxLength={4000} rows={4} className={field} value={message} onChange={e=>setMessage(e.target.value)}/></label>
      <label className="block text-sm">Priority<select className={field} value={priority} onChange={e=>setPriority(e.target.value)}><option value="normal">Normal</option><option value="important">Important</option><option value="urgent">Urgent</option></select></label>
      <label className="block text-sm">Related module (optional)<select className={field} value={related} onChange={e=>setRelated(e.target.value)}><option value="">No link</option>{modules.map(module=><option value={module.id} key={module.id}>{module.title}</option>)}</select></label>
    </fieldset><button type="submit" className={primary} disabled={busy||(!pending&&mode==="selected"&&!selected.length)}>{busy?"Checking…":pending?"Retry same send":"Preview & send"}</button></form>
    <h3 className="mt-6 font-bold">Sent notifications</h3><div className="mt-2 space-y-2">{sent?.items?.length?sent.items.map(item=><article key={item.id} className="rounded-lg border p-3 text-sm"><p className="break-words font-bold">{item.title}</p><p className="break-words">{item.message}</p><p className="mt-1 text-xs text-slate-500">{notificationDate(item.created_at)} · {item.readCount} / {item.recipientCount} marked read</p></article>):<p className="text-sm text-slate-500">No sent notifications loaded.</p>}</div>
  </section>;
}

function Preferences(){
  const [prefs,setPrefs]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  useEffect(()=>{const token=getApiToken();let active=true;apiRequest("notifications/preferences",{auth:token}).then(data=>{if(active&&token===getApiToken())setPrefs(data.preferences);}).catch(cause=>{if(active&&token===getApiToken())setError(cause.message);});return()=>{active=false;};},[]);
  async function save(category,enabled){const token=getApiToken();setBusy(true);setError("");try{const data=await apiRequest("notifications/preferences",{auth:token,method:"PUT",body:{category,enabled}});if(token===getApiToken())setPrefs(data.preferences);}catch(cause){if(token===getApiToken())setError(cause.message);}finally{setBusy(false);}}
  return <section className={card}><h2 className="text-lg font-bold">Notification preferences</h2>{error&&<p className="mt-2 break-words text-sm">{error}</p>}{prefs&&<div className="mt-3 space-y-2">{Object.entries(notificationCategories).filter(([key])=>key!=="system_error"&&key!=="announcement").map(([key,label])=><label key={key} className="flex min-h-10 items-center justify-between gap-3 rounded-lg border px-3 text-sm"><span>{label}</span><input type="checkbox" checked={Boolean(prefs[key])} disabled={busy} onChange={e=>save(key,e.target.checked)}/></label>)}</div>}<p className="mt-2 text-xs text-slate-500">Critical system notices and administrator announcements remain available.</p></section>;
}
function Centre(){
  const user=getCurrentUser();
  const {data,error,busy,load,markRead}=useNotifications(user?.id);
  return <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:px-6">
    <h1 className="text-2xl font-black">Notification centre</h1>
    <div className="grid gap-4 lg:grid-cols-2"><section className={card}><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Inbox {data?"· "+data.unreadCount+" unread":""}</h2><button type="button" className="min-h-10 rounded-lg border px-3 text-sm font-semibold" disabled={!data?.unreadCount} onClick={()=>markRead(null)}>Mark all read</button></div>{error&&<p role="status" className="mt-3 break-words rounded-lg border border-amber-200 p-3 text-sm">{error} <button type="button" onClick={()=>load()} className="font-bold underline">Retry</button></p>}<div className="mt-3"><NotificationItems items={data?.items||[]} markRead={markRead} admin={user?.role==="admin"}/></div>{data?.hasMore&&<button type="button" disabled={busy} className="mt-3 min-h-11 rounded-lg border px-3 text-sm" onClick={()=>load(data.page+1)}>Load older notifications</button>}</section><div className="space-y-4">{user?.role==="admin"&&<Composer/>}<Preferences/></div></div>
  </div>;
}

export default function NotificationsPage(){return <AuthGuard><Centre/></AuthGuard>;}
