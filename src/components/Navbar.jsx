"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Activity, BookOpen, ChartNoAxesCombined, ChevronDown, ClipboardList, GraduationCap, Home, LayoutDashboard, LogIn, LogOut, Menu, Moon, Settings, ShieldCheck, Sparkles, Sun, UserRound, UsersRound, X } from "lucide-react";
import { getCurrentUser, logout } from "@/lib/auth";
import { useTheme } from "@/lib/theme";
import NotificationBell from "@/components/NotificationBell";
import { Bell } from "lucide-react";

const adminGroups = [
  { title: "Workspace", items: [
    ["/admin", "Dashboard", LayoutDashboard],
    ["/admin/users", "User management", UsersRound],
    ["/admin/roles", "Roles & permissions", ShieldCheck],
    ["/admin/applications", "Applications", ClipboardList],
  ] },
  { title: "Learning management", items: [
    ["/admin/trainings", "Modules, sections & resources", BookOpen],
    ["/admin/assessments", "Assessment management", ClipboardList],
    ["/admin/assessments/ai", "AI test generation", Sparkles],
    ["/admin/users#results", "Results & user progress", Activity],
    ["/admin#reports", "Reports & analytics", ChartNoAxesCombined],
  ] },
];
const learnerGroups = [
  { title: "Learning", items: [
    ["/training", "My training", GraduationCap],
    ["/my-assessments", "My assessments", ClipboardList],
    ["/history", "My progress", Activity],
    ["/history#assessment-history", "Assessment results", ChartNoAxesCombined],
  ] },
];
const generalGroups = [{ title: "Company", items: [["/", "Home", Home], ["/apply", "Apply", ClipboardList]] }];

function groupsFor(user) {
  return user?.role === "admin" ? [...adminGroups, { title: "Learner view", items: learnerGroups[0].items }, ...generalGroups]
    : user ? [...learnerGroups, ...generalGroups] : generalGroups;
}

function currentLink(href, pathname, hash) {
  const [route, anchor] = href.split("#");
  if (anchor) return pathname === route && hash === "#" + anchor;
  if (route === "/admin/assessments/ai") return pathname === route || (pathname.startsWith("/admin/assessments/") && pathname.endsWith("/ai"));
  if (route === "/admin/assessments") return pathname === route || (pathname.startsWith(route + "/") && !pathname.endsWith("/ai"));
  if (route === "/" || route === "/admin") return pathname === route && !hash;
  return (pathname === route && !hash) || pathname.startsWith(route + "/");
}

export default function Navbar({ children }) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const [hash, setHash] = useState("");
  const [user, setUser] = useState(null);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [railHovered, setRailHovered] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const trigger = useRef(null);
  const drawer = useRef(null);
  const closeTimer = useRef(null);
  const gesture = useRef(null);
  const lastPath = useRef(pathname);
  const { isDark, toggleTheme } = useTheme();
  const id = user?.role === "admin" ? "admin-mobile-navigation" : "zd-mobile-navigation";

  useEffect(() => {
    const syncUser = () => setUser(getCurrentUser());
    syncUser();
    window.addEventListener("zd:auth-change", syncUser);
    window.addEventListener("storage", syncUser);
    return () => { window.removeEventListener("zd:auth-change", syncUser); window.removeEventListener("storage", syncUser); };
  }, []);

  const close = useCallback((restore = true) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setClosing(true);
    const finish = () => { setOpen(false); setClosing(false); if (restore) trigger.current?.focus(); };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) finish();
    else closeTimer.current = setTimeout(finish, 180);
  }, []);
  const show = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setClosing(false); setOpen(true);
  }, []);
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);
  useEffect(() => { setHash(window.location.hash); const change = () => setHash(window.location.hash); window.addEventListener("hashchange", change); return () => window.removeEventListener("hashchange", change); }, [pathname]);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (open) close(false);
  }, [pathname, open, close]);

  useEffect(() => {
    if (!open) return undefined;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawer.current?.querySelector("button")?.focus();
    const resize = window.matchMedia("(min-width: 1024px)");
    const onResize = () => { if (resize.matches) close(false); };
    resize.addEventListener("change", onResize);
    const keyboard = (event) => {
      if (event.key === "Escape") { event.preventDefault(); close(); }
      if (event.key !== "Tab") return;
      const nodes = [...(drawer.current?.querySelectorAll("a[href],button:not([disabled])") || [])].filter((node) => node.getClientRects().length);
      if (!nodes.length) return;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (event.shiftKey && (document.activeElement === first || !drawer.current?.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !drawer.current?.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", keyboard);
    return () => { document.body.style.overflow = oldOverflow; resize.removeEventListener("change", onResize); document.removeEventListener("keydown", keyboard); };
  }, [open, close]);

  function startGesture(event, mode) {
    if (event.pointerType !== "touch" || !event.isPrimary) return;
    gesture.current = { x: event.clientX, y: event.clientY, id: event.pointerId, mode };
  }
  function endGesture(event) {
    const start = gesture.current; gesture.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.7) return;
    if (start.mode === "open" && dx > 0) show();
    if (start.mode === "close" && dx < 0) close();
  }
  const signOut = () => { logout(); if (open) close(false); router.push("/login"); };
  const navigate = (href, mobile) => { setHash(href.includes("#") ? "#" + href.split("#")[1] : ""); if (mobile) close(false); };
  const renderLink = ([href, label, Icon], mobile) => <Link key={href} href={href} aria-label={label} title={label} aria-current={currentLink(href, pathname, hash) ? "page" : undefined} className="zd-nav-item" onClick={() => navigate(href, mobile)}><Icon aria-hidden="true" size={21}/><span className="zd-nav-label">{label}</span></Link>;
  const renderNav = (mobile) => <nav aria-label={user?.role === "admin" ? "Admin navigation" : "Main navigation"} className="zd-nav-scroll">
    {groupsFor(user).map((group) => <div className="zd-nav-group" key={group.title}>
      <button type="button" className="zd-nav-group-heading" aria-expanded={!collapsedGroups[group.title]} onClick={() => setCollapsedGroups((old) => ({ ...old, [group.title]: !old[group.title] }))}><span>{group.title}</span><ChevronDown size={14} aria-hidden="true" className={collapsedGroups[group.title] ? "-rotate-90" : ""}/></button>
      <div className={"zd-nav-group-items" + (collapsedGroups[group.title] ? " is-closed" : "")}><div>{group.items.map((item) => renderLink(item, mobile))}</div></div>
    </div>)}
    <div className="zd-nav-group">
      <p className="zd-nav-group-heading">Preferences</p>
      {user && renderLink(["/notifications", "Notifications", Bell], mobile)}
      {user && renderLink(["/profile", "Profile & settings", Settings], mobile)}
      <button type="button" className="zd-nav-item" onClick={toggleTheme} aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"} title={isDark ? "Light theme" : "Dark theme"} suppressHydrationWarning>{isDark ? <Sun size={21} aria-hidden="true"/> : <Moon size={21} aria-hidden="true"/>}<span className="zd-nav-label" suppressHydrationWarning>{isDark ? "Light theme" : "Dark theme"}</span></button>
      {user ? <button type="button" className="zd-nav-item" onClick={signOut} aria-label="Log out" title="Log out"><LogOut size={21} aria-hidden="true"/><span className="zd-nav-label">Log out</span></button> : <>{renderLink(["/login", "Log in", LogIn], mobile)}{renderLink(["/signup", "Sign up", UserRound], mobile)}</>}
    </div>
  </nav>;

  return <>
    <header className="zd-portal-header">
      <button ref={trigger} type="button" className="zd-mobile-trigger" aria-controls={id} aria-expanded={open} aria-label="Open navigation menu" onClick={show} onPointerDown={(e) => startGesture(e, "open")} onPointerUp={endGesture} onPointerCancel={() => { gesture.current = null; }}><Menu size={23} aria-hidden="true"/></button>
      <Link href="/" className="flex min-w-0 items-center gap-2.5" onClick={() => { if (open) close(false); }}>
        <img src="/zd-logo-header.webp" alt="Zameen Dost Group of Companies" className="h-11 w-auto max-w-[50px] rounded-lg bg-white object-contain p-0.5" width="50" height="56"/>
        <span className="truncate text-base font-extrabold tracking-tight sm:text-lg">Zameen <span className="text-blue-700 dark:text-blue-400">Dost</span></span>
      </Link>
      <span className="ml-auto hidden truncate text-xs font-semibold text-slate-500 sm:block">{user?.role === "admin" ? "Admin workspace" : user ? "Learning workspace" : "Learning portal"}</span>
      {user&&<NotificationBell key={user.id} user={user}/>} 
    </header>
    <aside className={"zd-desktop-rail" + (railHovered ? " is-hovered" : "")} aria-label="Workspace sidebar" onPointerEnter={event => { if (event.pointerType === "mouse") setRailHovered(true); }} onPointerLeave={() => setRailHovered(false)}>
      <div className="zd-rail-top"><div className="zd-nav-item" aria-hidden="true"><Menu size={21}/><span className="zd-nav-label">Workspace</span></div></div>
      {renderNav(false)}
      {user && <div className="zd-nav-account"><UserRound size={21} aria-hidden="true"/><span className="zd-nav-label"><strong>{user.name}</strong><small>{user.role === "admin" ? "Administrator" : "Learner"}</small></span></div>}
    </aside>
    <div className="zd-portal-content" inert={open ? true : undefined}>{children}</div>
    {open && <div className={"zd-drawer-layer" + (closing ? " is-closing" : "")} onPointerDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div ref={drawer} className="zd-mobile-drawer" id={id} role="dialog" aria-modal="true" aria-label="Workspace navigation" onPointerDown={(e) => { if (!e.target.closest("input,textarea,select")) startGesture(e,"close"); }} onPointerUp={endGesture} onPointerCancel={() => { gesture.current = null; }}>
        <div className="zd-drawer-title"><div><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Zameen Dost</p><h2 className="text-lg font-bold">{user?.role === "admin" ? "Admin workspace" : "Navigation"}</h2></div><button type="button" className="zd-drawer-close" aria-label="Close navigation menu" onClick={() => close()}><X size={23}/></button></div>
        {user && <div className="zd-mobile-account"><UserRound size={21}/><span className="min-w-0 break-words text-sm font-semibold">{user.name}</span></div>}
        {renderNav(true)}
      </div>
    </div>}
  </>;
}
