"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { getCurrentUser, logout } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

const navLinks = [
  { name: "Home", href: "/" },
  { name: "Training", href: "/training" },
  { name: "My progress", href: "/history" },
  { name: "Apply", href: "/apply" },
];

export default function Navbar() {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const trigger = useRef(null);
  const menu = useRef(null);
  const active = (href) => href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/');
  const { isDark, toggleTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [user, setUser] = useState(null);

  useEffect(() => {
    const syncUser = () => setUser(getCurrentUser());
    syncUser();
    window.addEventListener("zd:auth-change", syncUser);
    window.addEventListener("storage", syncUser);
    return () => {
      window.removeEventListener("zd:auth-change", syncUser);
      window.removeEventListener("storage", syncUser);
    };
  }, []);

  useEffect(() => { setIsOpen(false); }, [pathname]);
  useEffect(() => {
    if (!isOpen) return undefined;
    const close = (event) => {
      if (event.type === 'keydown' && event.key !== 'Escape') return;
      if (event.type === 'pointerdown' && (menu.current?.contains(event.target) || trigger.current?.contains(event.target))) return;
      setIsOpen(false);
      if (event.type === 'keydown') trigger.current?.focus();
    };
    document.addEventListener('keydown', close);
    document.addEventListener('pointerdown', close);
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('pointerdown', close); };
  }, [isOpen]);

  const handleLogout = () => {
    logout();
    setIsOpen(false);
    router.push("/login");
  };

  const authActions = (
    <div className="flex flex-wrap items-center gap-2">
      {user ? (
        <>
          {user.role === "admin" && (
            <Link className="rounded-xl px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50" href="/admin">
              Admin
            </Link>
          )}
          <span className="hidden max-w-32 truncate text-sm font-semibold text-slate-600 dark:text-slate-300 lg:block" title={user.name}>
            Hi, {user.name}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-xl border border-slate-200 bg-white/70 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:text-blue-700 dark:border-slate-600 dark:bg-slate-800/70 dark:text-slate-200"
          >
            Log out
          </button>
        </>
      ) : (
        <>
          <Link className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-blue-50 hover:text-blue-700 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-blue-300" href="/login">
            Log in
          </Link>
          <Link className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-blue-700/15 transition hover:brightness-105" href="/signup">
            Sign up
          </Link>
        </>
      )}
    </div>
  );

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/70 bg-white/75 shadow-sm shadow-slate-900/5 backdrop-blur-xl dark:border-slate-700/60 dark:bg-slate-900/70">
      <nav className="mx-auto flex min-h-16 min-w-0 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6 lg:px-8" aria-label="Main navigation">
        <Link href="/" className="flex min-w-0 items-center gap-2.5" onClick={() => setIsOpen(false)}>
          <img src="/zd-logo-header.webp" alt="Zameen Dost Group of Companies" className="h-12 w-auto max-w-[54px] rounded-lg bg-white object-contain p-0.5 shadow-sm" width="54" height="60" />
          <span className="truncate text-base font-extrabold tracking-tight text-slate-900 dark:text-slate-100 sm:text-lg">Zameen <span className="text-blue-700 dark:text-blue-400">Dost</span></span>
        </Link>

        <div className="hidden shrink-0 items-center gap-1 lg:flex">
          {navLinks.map((link) => (
            <Link key={link.href} href={link.href} aria-current={active(link.href) ? "page" : undefined} className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${active(link.href) ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300" : "text-slate-600 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-blue-300"}`}>
              {link.name}
            </Link>
          ))}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            title={isDark ? "Light theme" : "Dark theme"}
            suppressHydrationWarning
            className="ml-1 flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white/80 text-slate-700 transition hover:border-blue-200 hover:text-blue-700 dark:border-slate-600 dark:bg-slate-800/80 dark:text-slate-200"
          >
            {isDark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>

        <div className="hidden items-center gap-3 lg:flex">{authActions}</div>
        <button
          type="button"
          ref={trigger} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white/80 text-slate-700 dark:border-slate-600 dark:bg-slate-800/80 dark:text-slate-200 lg:hidden" aria-controls="zd-mobile-navigation"
          aria-label={isOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={isOpen}
          onClick={() => setIsOpen((open) => !open)}
        >
          <span className="text-xl leading-none">{isOpen ? "×" : "☰"}</span>
        </button>
      </nav>

      {isOpen && (
        <div ref={menu} id="zd-mobile-navigation" className="max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-t border-slate-100 bg-white/95 px-4 pb-5 pt-3 dark:bg-slate-900/95 shadow-lg lg:hidden">
          <div className="mx-auto max-w-7xl space-y-1">
            {navLinks.map((link) => (
              <Link key={link.href} href={link.href} onClick={() => setIsOpen(false)} aria-current={active(link.href) ? "page" : undefined} className={`block min-h-11 rounded-xl px-4 py-3 text-sm font-semibold ${active(link.href) ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300" : "text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-blue-300"}`}>
                {link.name}
              </Link>
            ))}
            <button
              type="button"
              onClick={() => { toggleTheme(); }}
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              title={isDark ? "Light theme" : "Dark theme"}
              className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:text-blue-700 dark:border-slate-600 dark:bg-slate-800/80 dark:text-slate-200"
            >
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
              {isDark ? "Light theme" : "Dark theme"}
            </button>
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              {user && <span className="min-w-0 max-w-full break-words text-sm font-semibold text-slate-600 dark:text-slate-300">Hi, {user.name}</span>}
              {authActions}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
