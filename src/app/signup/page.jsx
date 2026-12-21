"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { signup } from "@/lib/auth";

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    if (form.password !== form.confirmPassword) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    const result = await signup(form.name, form.email, form.password, form.confirmPassword);
    setBusy(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    router.push("/login?created=1");
  }

  return (
    <section className="flex min-h-[calc(100vh-10rem)] items-center justify-center px-4 py-14">
      <div className="w-full max-w-xl rounded-[2rem] border border-white/80 bg-white/80 p-7 shadow-2xl shadow-blue-950/10 backdrop-blur-xl sm:p-10">
        <div className="mb-7 flex items-center gap-4">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-700 to-cyan-500 font-black text-white shadow-md">ZD</span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Join the learning portal</p>
            <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-950">Create your account</h1>
          </div>
        </div>
        <p className="mb-7 text-sm leading-6 text-slate-500">Your account and future training progress are saved to the portal database and follow your account across sessions.</p>
        {error && <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700" role="alert">{error}</div>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-slate-700">Full name</span>
            <input type="text" autoComplete="name" maxLength={120} required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100" placeholder="Your name" />
          </label>
          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-slate-700">Email address</span>
            <input type="email" autoComplete="email" maxLength={190} required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100" placeholder="you@example.com" />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">Password</span>
              <input type="password" autoComplete="new-password" minLength={8} required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100" placeholder="At least 8 characters" />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">Confirm password</span>
              <input type="password" autoComplete="new-password" minLength={8} required value={form.confirmPassword} onChange={(event) => setForm({ ...form, confirmPassword: event.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100" placeholder="Repeat password" />
            </label>
          </div>
          <button type="submit" disabled={busy} className="mt-2 w-full rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-700/15 transition hover:brightness-105 disabled:cursor-wait disabled:opacity-70">
            {busy ? "Creating account…" : "Create account"}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-500">Already registered? <Link href="/login" className="font-bold text-blue-700 hover:text-cyan-700">Log in</Link></p>
        <p className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-500">Passwords are hashed by Laravel. Your account and training records are stored in the connected MySQL database.</p>
      </div>
    </section>
  );
}
