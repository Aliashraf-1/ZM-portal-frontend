"use client";

import Link from "next/link";
import { Bell, BellOff, Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiRequest, getApiToken } from "@/lib/api";
import { notificationCategories, notificationDate, safeNotificationLink, useNotifications } from "@/lib/notifications";

export function NotificationItems({items,markRead,admin=false,compact=false}) {
  const [notice,setNotice]=useState("");
  const [muting,setMuting]=useState(null);
  async function mute(item) {
    const token=getApiToken();
    if(!item.actor_id||muting!==null||!window.confirm("Mute this learner's routine notifications for 24 hours? Their activity and other administrators are unaffected."))return;
    setMuting(item.id);setNotice("");
    try {
      await apiRequest("admin/users/"+item.actor_id+"/notification-mute",{auth:token,method:"PUT",body:{category:"all",duration:"day"}});
      if(token===getApiToken())setNotice("Routine notifications muted for 24 hours.");
    }catch(cause){if(token===getApiToken())setNotice(cause.message);}
    finally{setMuting(null);}
  }
  if(!items.length)return <p className="p-4 text-sm text-slate-500">No notifications recorded.</p>;
  return <div className="min-w-0 space-y-2">{notice&&<p role="status" className="break-words px-2 text-xs">{notice}</p>}{items.map(item=>{
    const link=safeNotificationLink(item.action_url);
    return <article key={item.id} className={"min-w-0 rounded-xl border p-3 "+(item.read_at?"border-slate-200 dark:border-slate-700":"border-blue-200 bg-blue-50/70 dark:border-blue-800 dark:bg-blue-950/40")}>
      <div className="flex items-start justify-between gap-2"><p className="min-w-0 break-words text-sm font-bold">{item.title}</p>{!item.read_at&&<span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600" aria-label="Unread"/>}</div>
      <p className="mt-1 break-words text-xs leading-5 text-slate-600 dark:text-slate-300">{item.message}</p>
      <p className="mt-1 text-[11px] text-slate-500">{notificationCategories[item.category]||item.category} · {notificationDate(item.created_at)}{item.priority!=="normal"?" · "+item.priority:""}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {link&&<a href={link} className="inline-flex min-h-9 items-center rounded-lg border border-blue-200 px-2 text-xs font-semibold text-blue-700 dark:text-blue-300">View details</a>}
        {!item.read_at&&<button type="button" onClick={()=>markRead(item.id)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border px-2 text-xs"><Check size={13}/> Mark read</button>}
        {admin&&item.actor_id&&item.category!=="announcement"&&item.category!=="system_error"&&<button type="button" disabled={muting!==null} onClick={()=>mute(item)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border px-2 text-xs"><BellOff size={13}/> Mute user 24h</button>}
      </div>
    </article>;
  })}{compact&&<Link href="/notifications" className="block rounded-lg py-2 text-center text-sm font-bold text-blue-700 dark:text-blue-300">View all notifications</Link>}</div>;
}

export default function NotificationBell({user}) {
  const [open,setOpen]=useState(false);
  const root=useRef(null);
  const trigger=useRef(null);
  const {data,error,busy,load,markRead}=useNotifications(user.id,true);
  useEffect(()=>{
    if(!open)return undefined;
    const outside=event=>{if(!root.current?.contains(event.target))setOpen(false);};
    const escape=event=>{if(event.key==="Escape"){setOpen(false);trigger.current?.focus();}};
    document.addEventListener("pointerdown",outside);
    document.addEventListener("keydown",escape);
    return ()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};
  },[open]);
  return <div ref={root} className="zd-notification-root">
    <button ref={trigger} type="button" aria-label={data?"Notifications, "+data.unreadCount+" unread":"Notifications"} aria-expanded={open} aria-controls="zd-notification-popover" className="zd-notification-trigger" onClick={()=>{setOpen(!open);if(!open)load(1,true);}}>
      <Bell size={22} aria-hidden="true"/>{data?.unreadCount>0&&<span className="zd-notification-count">{data.unreadCount>99?"99+":data.unreadCount}</span>}
    </button>
    {open&&<section id="zd-notification-popover" className="zd-notification-popover" aria-label="Recent notifications">
      <div className="flex items-center justify-between gap-2"><h2 className="font-bold">Notifications</h2><button type="button" aria-label="Close notifications" className="rounded-lg p-2" onClick={()=>{setOpen(false);trigger.current?.focus();}}><X size={19}/></button></div>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 text-xs"><span>{data?data.unreadCount+" unread":busy?"Loading…":"Unread count unavailable"}</span>{data?.unreadCount>0&&<button type="button" onClick={()=>markRead(null)} className="font-bold text-blue-700 dark:text-blue-300">Mark all read</button>}</div>
      {error&&<p role="status" className="mb-2 break-words rounded-lg border border-amber-200 p-2 text-xs">{error} <button type="button" onClick={()=>load()} className="font-bold underline">Retry</button></p>}
      <div className="max-h-[55dvh] overflow-y-auto overscroll-contain"><NotificationItems items={data?.items||[]} markRead={markRead} admin={user.role==="admin"} compact/></div>
      {!data?.items?.length&&<Link href="/notifications" className="block rounded-lg p-2 text-center text-sm font-bold text-blue-700 dark:text-blue-300">Open notification centre</Link>}
    </section>}
  </div>;
}
