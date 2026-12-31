"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest, getApiToken } from "@/lib/api";

const changeKey = "zd_notification_revision";
export const notificationCategories = {
  registration:"New registrations", login:"Successful sign-ins", training_started:"Training started",
  resource_started:"Resource opened", resource_completed:"Resource completed", section_completed:"Section requirements met",
  module_completed:"Module completed", assessment_started:"Assessment started", assessment_submitted:"Assessment submitted",
  assessment_result:"Assessment results", attempts_exhausted:"Attempts exhausted", announcement:"Announcements", system_error:"Critical system notices",
};
export function safeNotificationLink(path) {
  return typeof path === "string" && /^\/(?:admin\/users(?:\?user=\d+)?|training\/[a-zA-Z0-9%._-]+|history(?:#assessment-history)?|my-assessments)$/.test(path) ? path : null;
}
export function notificationDate(value) {
  if (!value) return "Not recorded";
  // Laravel query builder may return a UTC database timestamp instead of ISO.
  const date = new Date(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value) ? value.replace(" ","T")+"Z" : value);
  return Number.isNaN(date.getTime()) ? "Not recorded" : date.toLocaleString();
}
export function notifyChanged() {
  window.dispatchEvent(new Event("zd:notifications-change"));
  try { localStorage.setItem(changeKey,String(Date.now())); } catch { /* optional cross-tab refresh */ }
}

export function useNotifications(userId, polling = false) {
  const [data,setData] = useState(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  const version=useRef(0);
  const request=useRef(null);
  const load=useCallback(async (page=1, quiet=false) => {
    const token=getApiToken();
    if (!userId || !token) return;
    if (quiet && request.current) return;
    request.current?.abort();
    const controller=new AbortController(); request.current=controller;
    const current=++version.current;
    if (!quiet) {setBusy(true);setError("");}
    try {
      const next=await apiRequest("notifications?page="+page,{auth:token,signal:controller.signal,timeoutMs:15000});
      if (current!==version.current||token!==getApiToken()) return;
      if (!Array.isArray(next.items)||!Number.isInteger(next.unreadCount)) throw new Error("Notification data is unavailable.");
      setData(old=>({...next,items:page===1?next.items:[...new Map([...(old?.items||[]),...next.items].map(item=>[item.id,item])).values()]}));
      setError("");
    } catch (cause) {
      if (!controller.signal.aborted && current===version.current && token===getApiToken()) setError(cause.message||"Notifications are unavailable.");
    } finally {
      if (current===version.current) {request.current=null;setBusy(false);}
    }
  },[userId]);
  useEffect(()=>{
    setData(null);setError("");
    if (!userId) return undefined;
    load();
    const refresh=()=>{if(document.visibilityState!=="hidden")load(1,true);};
    const storage=event=>{if(event.key===changeKey||event.key==="zd_auth"||event.key===null)refresh();};
    const interval=polling?setInterval(refresh,30000):null;
    document.addEventListener("visibilitychange",refresh);
    window.addEventListener("zd:notifications-change",refresh);
    window.addEventListener("storage",storage);
    return ()=>{
      ++version.current;request.current?.abort();request.current=null;
      if(interval)clearInterval(interval);
      document.removeEventListener("visibilitychange",refresh);
      window.removeEventListener("zd:notifications-change",refresh);
      window.removeEventListener("storage",storage);
    };
  },[userId,polling,load]);
  const markRead=useCallback(async id=>{
    const token=getApiToken();
    if (!token) return;
    try {
      const result=await apiRequest(id==null?"notifications/read-all":"notifications/"+id+"/read",{auth:token,method:"POST"});
      if(token!==getApiToken())return;
      setData(old=>old?{...old,unreadCount:result.unreadCount,items:old.items.map(item=>id==null||item.id===id?{...item,read_at:item.read_at||new Date().toISOString()}:item)}:old);
      notifyChanged();
    } catch(cause) {if(token===getApiToken())setError(cause.message||"Could not mark notification as read.");}
  },[]);
  return {data,error,busy,load,markRead};
}
