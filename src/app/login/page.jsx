"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { login } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [createdMessage, setCreatedMessage] = useState(false);

  useEffect(() => {
    setCreatedMessage(new URLSearchParams(window.location.search).get("created") === "1");
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const result = await login(form.email, form.password);
    setBusy(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const next = params.get("next");
    const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/training";
    router.replace(safeNext);
  }

  return (
    <section className="flex min-h-[calc(100vh-10rem)] items-center justify-center px-4 py-14">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/80 bg-white/75 shadow-2xl shadow-blue-950/10 backdrop-blur-xl md:grid-cols-[0.9fr_1.1fr]">
        <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-blue-800 via-blue-700 to-cyan-600 p-10 text-white md:flex">
          <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full border-[32px] border-white/10" />
          <div className="absolute -bottom-24 -left-20 h-72 w-72 rounded-full bg-cyan-400/15 blur-sm" />
          <div className="relative">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-xl font-black ring-1 ring-white/20">ZD</span>
            <p className="mt-12 text-xs font-bold uppercase tracking-[0.22em] text-blue-100">Welcome back</p>
            <h1 className="mt-3 text-4xl font-black leading-tight">Good work starts with a clear next step.</h1>
            <p className="mt-5 max-w-sm text-sm leading-7 text-blue-100">Sign in to continue your training, pick up where you left off, and keep your progress together.</p>
          </div>
          <p className="relative text-xs text-blue-100/80">Zameen Dost · Learning Portal</p>
        </div>

        <div className="p-7 sm:p-10 lg:p-12">
          <div className="mb-8 md:hidden">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-700 to-cyan-500 font-black text-white">ZD</span>
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Member access</p>
          <h2 className="mt-2 text-3xl font-black tracking-tight text-slate-950">Log in</h2>
          <p className="mt-2 text-sm text-slate-500">Use your account email and password.</p>

          {createdMessage && <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Account created. Log in to start your training.</div>}
          {error && <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700" role="alert">{error}</div>}

          <form onSubmit={handleSubmit} className="mt-7 space-y-5">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">Email address</span>
              <input type="email" name="email" autoComplete="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-100" placeholder="you@example.com" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">Password</span>
              <input type="password" name="password" autoComplete="current-password" required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-100" placeholder="Enter your password" />
            </label>
            <button type="submit" disabled={busy} className="w-full rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-700/15 transition hover:brightness-105 disabled:cursor-wait disabled:opacity-70">
              {busy ? "Signing in…" : "Log in"}
            </button>
          </form>
          <p className="mt-6 text-center text-sm text-slate-500">New to Zameen Dost? <Link href="/signup" className="font-bold text-blue-700 hover:text-cyan-700">Create an account</Link></p>
          <p className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-500">Your account and training records are stored by the Laravel API. Your sign-in token stays in this browser until you log out; use a unique password.</p>
        </div>
      </div>
    </section>
  );
}
