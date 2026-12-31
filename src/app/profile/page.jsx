"use client";
import { useEffect, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import RolePicker from "@/components/RolePicker";
import { getCurrentUser } from "@/lib/auth";

function Account() {
  const [user,setUser] = useState(null);
  useEffect(() => {
    const update=()=>setUser(getCurrentUser());
    update(); window.addEventListener("zd:auth-change",update);
    return ()=>window.removeEventListener("zd:auth-change",update);
  },[]);
  return <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
    <div className="zd-section-card rounded-2xl border p-6">
      <p className="text-xs font-bold uppercase tracking-widest text-blue-700">Account</p>
      <h1 className="mt-2 text-2xl font-extrabold">Profile & settings</h1>
      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        <div><dt className="text-xs text-slate-500">Name</dt><dd className="font-bold break-words">{user?.name || "—"}</dd></div>
        <div><dt className="text-xs text-slate-500">Email</dt><dd className="font-bold break-all">{user?.email || "—"}</dd></div>
        <div><dt className="text-xs text-slate-500">Account role</dt><dd className="font-bold capitalize">{user?.role || "—"}</dd></div>
      </dl>
      <p className="mt-5 text-sm text-slate-500">Theme preferences are available in the sidebar. Contact your administrator for account changes.</p>
    </div>
    {user&&user.role!=="admin"&&<div className="mt-4"><RolePicker user={user} onSelected={setUser}/></div>}
  </section>;
}
export default function Page(){return <AuthGuard><Account/></AuthGuard>;}
