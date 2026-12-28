"use client";

import { useState } from "react";
import { CheckCircle2, LoaderCircle, ShieldCheck, UserCog } from "lucide-react";
import { getCurrentUser, selectRole } from "@/lib/auth";

/**
 * Role picker (#4): shown to learners who have one or more roles assigned but have not yet
 * picked the role they are acting as. Picking a role filters the modules/sections they see.
 * Admins never see this (they bypass role filtering).
 */
export default function RolePicker({ user = getCurrentUser(), onSelected }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!user || user.role === "admin") return null;

  const roles = user.roles || [];
  // If the backend reported roles but none loaded (e.g. roles tables not migrated yet),
  // show a clear message instead of silently rendering nothing.
  const hasAssignedRoles = Array.isArray(user.roles);
  if (roles.length === 0) {
    if (!hasAssignedRoles) return null;
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 shadow-lg shadow-amber-950/5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <UserCog size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-700">Role selection</p>
            <h2 className="mt-1 text-lg font-black text-slate-950">Role section is not ready yet</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Your account has roles assigned, but the role tables are not set up on the server yet. Run the
              database migration, then refresh this page to choose your role.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const selected = user.selectedRoleId;
  const selectedRole = roles.find((role) => role.id === selected);

  async function choose(role) {
    setBusy(true);
    setError("");
    const result = await selectRole(role.id);
    setBusy(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    onSelected?.(result.user);
  }

  return (
    <section className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 shadow-lg shadow-indigo-950/5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-700">
          <UserCog size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-700">Choose your role</p>
          <h2 className="mt-1 text-lg font-black text-slate-950">
            {selectedRole ? `Active role: ${selectedRole.name}` : "Select the role you're training as"}
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Your role determines which modules, sections, and documents are available to you. You can change it anytime.
          </p>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
          {error}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        {roles.map((role) => {
          const isActive = role.id === selected;
          return (
            <button
              key={role.id}
              type="button"
              onClick={() => choose(role)}
              disabled={busy}
              className={`inline-flex min-h-12 items-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold transition disabled:opacity-50 ${
                isActive
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300"
              }`}
            >
              {busy ? <LoaderCircle size={16} className="animate-spin" /> : isActive ? <CheckCircle2 size={16} /> : null}
              {role.name}
            </button>
          );
        })}
        {selected && (
          <button
            type="button"
            onClick={() => choose(null)}
            disabled={busy}
            className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-500 transition hover:border-slate-300 disabled:opacity-50"
          >
            <ShieldCheck size={16} /> No restriction
          </button>
        )}
      </div>
    </section>
  );
}
