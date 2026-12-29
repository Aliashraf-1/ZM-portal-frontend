"use client";

import Link from "next/link";
import { Component, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Plus, Save, Trash2, UserCog } from "lucide-react";
import AuthGuard from "@/components/AuthGuard";
import {
  createRole, deleteRole, getAdminModules, getRoles, syncRoleSections, updateRole,
} from "@/lib/content";

const EMPTY_ITEMS = Object.freeze([]);

function itemId(value) {
  const id = typeof value === "number" || (typeof value === "string" && /^\d+$/.test(value)) ? Number(value) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function normalizeSections(value) {
  if (!Array.isArray(value)) return EMPTY_ITEMS;
  return Array.from(new Map(value.filter((section) => section && itemId(section.id) !== null).map((section) => [itemId(section.id), {
    ...section,
    id: itemId(section.id),
    title: typeof section.title === "string" ? section.title : "Untitled section",
  }])).values());
}

function normalizeRole(role) {
  if (!role || typeof role !== "object" || itemId(role.id) === null) return null;
  return {
    ...role,
    id: itemId(role.id),
    name: typeof role.name === "string" ? role.name : "Untitled role",
    description: typeof role.description === "string" ? role.description : "",
    sections: normalizeSections(role.sections),
  };
}

function errorMessage(error, fallback) {
  return typeof error?.message === "string" && error.message ? error.message : fallback;
}

// Wrap the roles list so a single malformed role never crashes the whole page.
class RoleCardBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5 text-sm text-rose-700">
          This role could not be displayed. Refresh the page and try again.
        </div>
      );
    }
    return this.props.children;
  }
}

function StatusMessage({ message, error = false }) {
  if (!message) return null;
  return <p className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`} role={error ? "alert" : "status"}>{!error && <Check size={15} className="mr-1.5 inline" />}{message}</p>;
}

function RoleCard({ role, allSections, onMessage, onChanged }) {
  // A stable empty list avoids the effect repeatedly setting state for a missing relation.
  const roleSections = Array.isArray(role.sections) ? role.sections : EMPTY_ITEMS;
  const [editing, setEditing] = useState({ name: role.name ?? "", description: role.description ?? "" });
  const [selectedSections, setSelectedSections] = useState(() => new Set(roleSections.map((s) => s.id)));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSelectedSections(new Set(roleSections.map((s) => s.id)));
  }, [roleSections]);

  useEffect(() => {
    setEditing({ name: role.name, description: role.description });
  }, [role.name, role.description]);

  function toggleSection(id) {
    setSelectedSections((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function saveRole() {
    if (busy) return;
    if (!editing.name.trim()) {
      onMessage("Enter a role name.", true);
      return;
    }
    setBusy(true); onMessage("");
    try {
      await updateRole(role.id, { name: editing.name.trim(), description: editing.description.trim() });
      onMessage(`“${editing.name.trim()}” updated.`);
      await onChanged();
    } catch (error) { onMessage(errorMessage(error, "Could not save the role."), true); }
    finally { setBusy(false); }
  }

  async function saveSections() {
    if (busy) return;
    setBusy(true); onMessage("");
    try {
      await syncRoleSections(role.id, Array.from(selectedSections));
      onMessage("Section access updated for this role.");
      await onChanged();
    } catch (error) { onMessage(errorMessage(error, "Could not update section access."), true); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (busy) return;
    if (!window.confirm(`Delete the role “${role.name}”? Its assignments will be removed. Sections with no remaining role assignments become available to all learners.`)) return;
    setBusy(true); onMessage("");
    try { await deleteRole(role.id); onMessage("Role deleted."); await onChanged(); }
    catch (error) { onMessage(errorMessage(error, "Could not delete the role."), true); }
    finally { setBusy(false); }
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white/85 p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700"><UserCog size={20} /></span>
          <div className="min-w-0">
            <h3 className="text-lg font-extrabold text-slate-900">{role.name ?? "Untitled role"}</h3>
            <p className="mt-1 text-xs text-slate-500">{role.description || "No description."}</p>
            <p className="mt-1 text-[11px] font-semibold text-slate-400">{roleSections.length} section(s) assigned</p>
          </div>
        </div>
        <button type="button" onClick={remove} disabled={busy} aria-label={`Delete ${role.name}`} className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50 disabled:opacity-30"><Trash2 size={16} /></button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Role name</span>
          <input required maxLength={120} disabled={busy} value={editing.name} onChange={(event) => { const value = event.currentTarget.value; setEditing((current) => ({ ...current, name: value })); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" />
        </label>
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Description</span>
          <input maxLength={500} disabled={busy} value={editing.description} onChange={(event) => { const value = event.currentTarget.value; setEditing((current) => ({ ...current, description: value })); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" />
        </label>
      </div>

      <div className="mt-4">
        <p className="mb-2 text-xs font-bold text-slate-600">Sections this role can access</p>
        <p className="mb-3 text-xs leading-5 text-slate-500">Sections with no role assignments are available to all learners. Assigned sections require an assigned role; learners can filter by their selected role.</p>
        {allSections.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-sm text-slate-500">No sections exist yet. Add content in a module first.</p>
        ) : (
          <div className="max-h-64 space-y-2 overflow-auto rounded-xl border border-slate-100 bg-slate-50/60 p-3">
            {allSections.map((section) => (
              <label key={section.id} className="flex min-h-11 items-center gap-3 rounded-lg bg-white px-3 py-2 text-sm text-slate-700">
                <input type="checkbox" disabled={busy} checked={selectedSections.has(section.id)} onChange={() => toggleSection(section.id)} className="h-4 w-4 accent-indigo-700" />
                <span className="min-w-0 flex-1"><span className="font-semibold text-slate-800">{section.title}</span><span className="block text-xs text-slate-500">{section.moduleTitle}</span></span>
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={saveRole} disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-700 disabled:opacity-50"><Save size={14} /> Save role</button>
        <button type="button" onClick={saveSections} disabled={busy || allSections.length === 0} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-50 px-4 py-2.5 text-xs font-bold text-indigo-700 disabled:opacity-50"><Check size={14} /> Save section access</button>
      </div>
    </article>
  );
}

function RolesManager() {
  const [roles, setRoles] = useState([]);
  const [modules, setModules] = useState([]);
  const [draft, setDraft] = useState({ name: "", description: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const loadId = useRef(0);
  const creating = useRef(false);

  const load = useCallback(async () => {
    const requestId = ++loadId.current;
    setLoading(true);
    const [roleResult, moduleResult] = await Promise.allSettled([getRoles(), getAdminModules()]);
    if (requestId !== loadId.current) return;
    const errors = [];
    if (roleResult.status === "fulfilled" && Array.isArray(roleResult.value)) {
      setRoles(roleResult.value.map(normalizeRole).filter(Boolean));
    } else {
      errors.push(errorMessage(roleResult.reason, "Could not load roles."));
    }
    if (moduleResult.status === "fulfilled" && Array.isArray(moduleResult.value)) {
      setModules(moduleResult.value.filter((module) => module && typeof module === "object").map((module) => ({
        ...module,
        title: typeof module.title === "string" ? module.title : "Untitled module",
        sections: normalizeSections(module.sections),
      })));
    } else {
      errors.push(errorMessage(moduleResult.reason, "Could not load training sections."));
    }
    if (errors.length) { setMessage(errors.join(" ")); setError(true); }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    return () => { loadId.current += 1; };
  }, [load]);

  async function addRole(event) {
    event.preventDefault();
    if (creating.current) return;
    if (!draft.name.trim()) {
      setMessage("Enter a role name."); setError(true);
      return;
    }
    creating.current = true;
    setBusy(true); setMessage(""); setError(false);
    try {
      const created = normalizeRole(await createRole({ name: draft.name.trim(), description: draft.description.trim() }));
      if (created) setRoles((current) => [...current.filter((role) => role.id !== created.id), created]);
      setDraft({ name: "", description: "" });
      setMessage("Role created.");
      await load();
    } catch (requestError) { setMessage(errorMessage(requestError, "Could not create the role.")); setError(true); }
    finally { creating.current = false; setBusy(false); }
  }

  // Flatten every module's sections into a single list for the section picker.
  const allSections = modules.flatMap((module) => module.sections.map((section) => ({ ...section, moduleTitle: module.title })));

  return (
    <section className="mx-auto max-w-6xl px-4 py-9 sm:px-6 lg:px-8 lg:py-12">
      <Link href="/admin" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-blue-200 hover:text-blue-700"><ArrowLeft size={15} /> Admin</Link>
      <header className="mt-4">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-700">Access control</p>
        <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-950">Roles &amp; Section Access</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Create named roles (Sales Officer, Calling Agent, etc.) and choose which sections each role can see. Learners pick their role after login to see only the modules and sections allowed for that role.</p>
      </header>

      <div className="mt-6">
        <StatusMessage message={message} error={error} />
      </div>

      <form onSubmit={addRole} className="mt-6 grid gap-4 rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/40 p-5 sm:grid-cols-3">
        <label className="block sm:col-span-1"><span className="mb-1.5 block text-xs font-bold text-slate-600">New role name</span>
          <input required maxLength={120} disabled={busy} value={draft.name} onChange={(event) => { const value = event.currentTarget.value; setDraft((current) => ({ ...current, name: value })); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" placeholder="e.g. Sales Officer" />
        </label>
        <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Description (optional)</span>
          <input maxLength={500} disabled={busy} value={draft.description} onChange={(event) => { const value = event.currentTarget.value; setDraft((current) => ({ ...current, description: value })); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" placeholder="What this role is responsible for" />
        </label>
        <button type="submit" disabled={busy} className="sm:col-span-3 inline-flex min-h-11 justify-center items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-700 to-violet-500 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Plus size={16} /> {busy ? "Creating role…" : "Create role"}</button>
      </form>

      <div className="mt-6 space-y-4">
        {loading && <p className="text-sm text-slate-500" role="status">Loading roles and sections…</p>}
        {!loading && !error && roles.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-5 py-10 text-center text-sm text-slate-500">No roles yet. Create your first role above.</div>}
        {roles.map((role) => (
          <RoleCardBoundary key={role.id}>
            <RoleCard role={role} allSections={allSections} onMessage={(text, isErr) => { setMessage(text); setError(Boolean(isErr)); }} onChanged={load} />
          </RoleCardBoundary>
        ))}
      </div>
    </section>
  );
}

export default function RolesPage() {
  return <AuthGuard><RolesManager /></AuthGuard>;
}
