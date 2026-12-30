"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, LoaderCircle, Search, ShieldCheck, UserCog, X } from "lucide-react";
import { getCurrentUser, selectRole } from "@/lib/auth";

/**
 * Role picker (#2 critical bug — role dropdown crash).
 *
 * The previous version used a row of buttons, which the spec flagged as a crash
 * source. This is a proper controlled dropdown with open / search / select /
 * clear / update. Every value is normalised and null-guarded so an unexpected
 * API response shape or an undefined role never throws during render.
 *
 * Behaviour:
 *  - Opens on click; closes on outside-click or Escape.
 *  - Searchable by role name (case-insensitive).
 *  - Selecting a role calls the backend and updates the session.
 *  - "All assigned roles" clears the filter without granting additional access.
 *  - Loading and error states are explicit; errors never crash the page.
 */
export default function RolePicker({ user = getCurrentUser(), onSelected }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const selectingRef = useRef(false);

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event) {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    }
    function onKeyDown(event) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Focus the search field when the dropdown opens.
  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 0);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  // Normalise roles so a malformed API payload can never crash render.
  const rawRoles = user?.roles;
  const roles = Array.isArray(rawRoles)
    ? rawRoles
        .filter((role) => role && typeof role === "object"
          && (typeof role.id === "number" || (typeof role.id === "string" && /^\d+$/.test(role.id)))
          && Number.isSafeInteger(Number(role.id)) && Number(role.id) > 0)
        .map((role) => ({
          id: Number(role.id),
          name: typeof role.name === "string" ? role.name : "Untitled role",
          slug: role.slug,
        }))
    : [];

  if (!user || user.role === "admin") return null;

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
            <h2 className="mt-1 text-lg font-black text-slate-950">No training roles assigned</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              You can access training available to all learners. Ask your administrator to assign a role
              if you need additional training.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const selectedId = user.selectedRoleId ?? null;
  const selectedRole = roles.find((role) => String(role.id) === String(selectedId)) || null;

  const filtered = query.trim()
    ? roles.filter((role) =>
        role.name.toLowerCase().includes(query.trim().toLowerCase())
      )
    : roles;

  async function choose(role) {
    if (selectingRef.current) return;
    selectingRef.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await selectRole(role.id);
      if (!result.success) {
        setError(result.error || "Could not select that role.");
        return;
      }
      setOpen(false);
      setQuery("");
      onSelected?.(result.user);
    } catch (requestError) {
      setError(requestError?.message || "Could not select that role.");
    } finally {
      selectingRef.current = false;
      setBusy(false);
    }
  }

  async function clearRole() {
    if (selectingRef.current) return;
    selectingRef.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await selectRole(null);
      if (!result.success) {
        setError(result.error || "Could not clear the role.");
        return;
      }
      setOpen(false);
      setQuery("");
      onSelected?.(result.user);
    } catch (requestError) {
      setError(requestError?.message || "Could not clear the role.");
    } finally {
      selectingRef.current = false;
      setBusy(false);
    }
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
            {selectedRole ? `Active role: ${selectedRole.name}` : "Training for all your assigned roles"}
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            Choose a role to focus your training, or show training for all roles assigned to your account.
          </p>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
          {error}
        </div>
      )}

      <div ref={containerRef} className="mt-4 relative">
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          disabled={busy}
          aria-haspopup="listbox"
          aria-expanded={open}
          className="inline-flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold transition hover:border-indigo-300 disabled:opacity-50"
        >
          <span className="flex min-w-0 items-center gap-2">
            {busy ? (
              <LoaderCircle size={16} className="shrink-0 animate-spin" />
            ) : selectedRole ? (
              <Check size={16} className="shrink-0 text-indigo-600" />
            ) : (
              <UserCog size={16} className="shrink-0 text-slate-400" />
            )}
            <span className={`truncate ${selectedRole ? "text-slate-800" : "text-slate-400"}`}>
              {selectedRole ? selectedRole.name : "All assigned roles"}
            </span>
          </span>
          <ChevronDown size={18} className={`shrink-0 text-slate-400 transition ${open ? "rotate-180" : ""}`} />
        </button>

        {open && (
          <div
            role="listbox"
            aria-label="Available roles"
            className="relative z-30 mt-2 w-full rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 dark:border-slate-700 sm:absolute sm:overflow-hidden"
          >
            <div className="border-b border-slate-100 p-2">
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(event) => setQuery(event.currentTarget.value)}
                  placeholder="Search roles…"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none transition focus:border-indigo-400 focus:bg-white"
                />
              </div>
            </div>

            <div className="max-h-[min(14rem,40dvh)] overflow-y-auto overscroll-contain py-1">
              {filtered.length === 0 ? (
                <p className="px-4 py-6 text-center text-sm text-slate-400">No roles match “{query}”.</p>
              ) : (
                filtered.map((role) => {
                  const isActive = String(role.id) === String(selectedId);
                  return (
                    <button
                      key={role.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onClick={() => choose(role)}
                      disabled={busy}
                      className={`flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left text-sm transition ${
                        isActive ? "bg-indigo-50 text-indigo-700" : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {isActive ? <Check size={16} className="shrink-0" /> : <span className="h-4 w-4 shrink-0" />}
                      <span className="min-w-0 [overflow-wrap:anywhere]">{role.name}</span>
                    </button>
                  );
                })
              )}
            </div>

            <div className="border-t border-slate-100 p-2">
              <button
                type="button"
                onClick={clearRole}
                disabled={busy || !selectedRole}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-slate-500 transition hover:bg-slate-50 disabled:opacity-40"
              >
                <ShieldCheck size={15} /> All assigned roles
                {selectedRole && <X size={14} className="ml-auto" />}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
