"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LayoutGrid, X } from "lucide-react";

const links = [
  { href: "/admin", label: "Overview", icon: LayoutGrid },
  { href: "/admin/trainings", label: "Trainings", icon: LayoutGrid },
  { href: "/admin/roles", label: "Roles", icon: LayoutGrid },
  { href: "/admin/users", label: "Users", icon: LayoutGrid },
  { href: "/admin/applications", label: "Applications", icon: LayoutGrid },
];

export default function AdminNav({ collapsed = false, onToggle }) {
  const pathname = usePathname() || "/admin";
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return undefined;
    const escape = (event) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [open]);
  const active = (href) => href === "/admin" ? pathname === href : pathname.startsWith(href);
  const linkList = (mobile = false) => links.map((link) => {
    const Icon = link.icon;
    return (
      <Link
        key={link.href}
        href={link.href}
        onClick={() => mobile && setOpen(false)}
        aria-current={active(link.href) ? "page" : undefined}
        className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${active(link.href) ? "bg-gradient-to-r from-blue-700 to-cyan-600 text-white shadow-md shadow-blue-900/10" : "text-slate-600 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-300"}`}
      >
        <Icon size={16} className="shrink-0" />
        <span className={collapsed && !mobile ? "hidden" : ""}>{link.label}</span>
      </Link>
    );
  });

  return (
    <aside className="min-w-0 md:sticky md:top-24 md:self-start">
      {/* Toggle button (left side) to collapse/expand the sidebar. */}
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Expand admin sidebar" : "Collapse admin sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="mb-3 hidden min-h-11 w-full items-center justify-center gap-2 lg:flex rounded-2xl border border-white/80 bg-white/80 px-4 py-3 text-sm font-bold text-slate-700 shadow-sm backdrop-blur dark:border-slate-700/60 dark:bg-slate-800/80 dark:text-slate-200"
        >
          {collapsed ? "›" : "‹ Menu"}
        </button>
      )}
      <button ref={trigger} type="button" onClick={() => setOpen(true)} className="mb-3 flex min-h-11 w-full items-center justify-between rounded-2xl border border-white/80 bg-white/80 px-4 py-3 text-sm font-bold text-slate-700 shadow-sm backdrop-blur lg:hidden dark:border-slate-700/60 dark:bg-slate-800/80 dark:text-slate-200" aria-expanded={open} aria-controls="admin-mobile-navigation">Admin navigation <span aria-hidden="true">☰</span></button>
      <nav className={`hidden space-y-1 rounded-2xl border lg:block border-white/80 bg-white/80 p-2 shadow-md shadow-blue-950/5 backdrop-blur dark:border-slate-700/60 dark:bg-slate-800/80 ${collapsed ? "lg:w-16" : "lg:w-full"}`} aria-label="Admin navigation">{linkList()}</nav>
      {open && <div className="fixed inset-x-0 bottom-0 top-16 z-[60] overflow-y-auto overscroll-contain bg-slate-950/35 p-3 backdrop-blur-[2px] lg:hidden" onPointerDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}><nav id="admin-mobile-navigation" className="ml-auto max-h-full max-w-sm overflow-y-auto rounded-2xl border border-white/80 bg-white p-3 shadow-2xl dark:border-slate-700/60 dark:bg-slate-900" aria-label="Admin navigation"><div className="mb-2 flex items-center justify-between px-2 py-1"><span className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Admin menu</span><button type="button" onClick={() => setOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"><X size={18} /></button></div><div className="space-y-1">{linkList(true)}</div></nav></div>}
    </aside>
  );
}
