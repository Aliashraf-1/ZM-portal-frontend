"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { X } from "lucide-react";

const links = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/trainings", label: "Trainings" },
  { href: "/admin/training-analytics", label: "Training analytics" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/applications", label: "Applications" },
];

export default function AdminNav() {
  const pathname = usePathname() || "/admin";
  const [open, setOpen] = useState(false);
  const active = (href) => href === "/admin" ? pathname === href : pathname.startsWith(href);
  const linkList = (mobile = false) => links.map((link) => <Link key={link.href} href={link.href} onClick={() => mobile && setOpen(false)} aria-current={active(link.href) ? "page" : undefined} className={`block rounded-xl px-4 py-3 text-sm font-semibold transition ${active(link.href) ? "bg-gradient-to-r from-blue-700 to-cyan-600 text-white shadow-md shadow-blue-900/10" : "text-slate-600 hover:bg-blue-50 hover:text-blue-700"}`}>{link.label}</Link>);

  return (
    <aside className="min-w-0 md:sticky md:top-24 md:self-start">
      <button type="button" onClick={() => setOpen(true)} className="mb-4 flex min-h-11 w-full items-center justify-between rounded-2xl border border-white/80 bg-white/80 px-4 py-3 text-sm font-bold text-slate-700 shadow-sm backdrop-blur lg:hidden" aria-expanded={open} aria-controls="admin-mobile-navigation">Admin navigation <span aria-hidden="true">☰</span></button>
      <nav className="hidden space-y-1 rounded-2xl border border-white/80 bg-white/80 p-2 shadow-md shadow-blue-950/5 backdrop-blur lg:block" aria-label="Admin navigation">{linkList()}</nav>
      {open && <div className="fixed inset-x-0 bottom-0 top-16 z-[60] bg-slate-950/35 p-4 backdrop-blur-[2px] md:hidden" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}><nav id="admin-mobile-navigation" className="ml-auto max-w-sm rounded-2xl border border-white/80 bg-white p-3 shadow-2xl" aria-label="Admin navigation"><div className="mb-2 flex items-center justify-between px-2 py-1"><span className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Admin menu</span><button type="button" onClick={() => setOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100" aria-label="Close admin navigation"><X size={18} /></button></div><div className="space-y-1">{linkList(true)}</div></nav></div>}
    </aside>
  );
}
