"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowRight, ArrowUp, Clock3, Layers3, Plus, Trash2 } from "lucide-react";
import { createTrainingModule, deleteTrainingModule, getAdminModules, reorderTrainingModules, updateTrainingModule } from "@/lib/content";
import { courseIconOptions, CourseIcon } from "@/lib/icons";

const EMPTY_MODULE = { title: "", slug: "", icon: "book-open-check", short_description: "", estimated_minutes: 15 };

function makeSlug(value) {
  return String(value || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120);
}

export default function AdminTrainingsPage() {
  const router = useRouter();
  const [modules, setModules] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [listLoaded, setListLoaded] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(EMPTY_MODULE);
  const [formError, setFormError] = useState("");
  const [creating, setCreating] = useState(false);

  const loadModules = useCallback(async () => {
    setLoading(true);
    setListError("");
    try { setModules(await getAdminModules()); setListLoaded(true); }
    catch (requestError) { setListError(requestError.message || "Could not load training modules."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadModules(); }, [loadModules]);

  function patchForm(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    if (key === "title" && (!form.slug || form.slug === makeSlug(form.title))) {
      setForm((current) => ({ ...current, title: value, slug: makeSlug(value) }));
    }
  }

  async function createModule(event) {
    event.preventDefault();
    const payload = { ...form, title: form.title.trim(), slug: form.slug.trim(), estimated_minutes: Number(form.estimated_minutes) || 15, is_active: true };
    setCreating(true);
    setFormError("");
    try {
      const created = await createTrainingModule(payload);
      setShowCreate(false);
      setForm(EMPTY_MODULE);
      router.push(`/admin/trainings/${created.id}`);
    } catch (requestError) { setFormError(requestError.message || "Could not create this module."); }
    finally { setCreating(false); }
  }

  async function toggleActive(module) {
    setBusyId(module.id);
    setNotice("");
    try {
      const updated = await updateTrainingModule(module.id, { is_active: !module.is_active });
      setModules((current) => current.map((item) => item.id === module.id ? updated : item));
      setNotice(`${updated.title} is now ${updated.is_active ? "active" : "inactive"}.`);
    } catch (requestError) { setError(requestError.message || "Could not update module status."); }
    finally { setBusyId(null); }
  }

  async function moveModule(index, direction) {
    const destination = index + direction;
    if (destination < 0 || destination >= modules.length) return;
    const reordered = [...modules];
    [reordered[index], reordered[destination]] = [reordered[destination], reordered[index]];
    setBusyId(reordered[index].id);
    setError("");
    try { setModules(await reorderTrainingModules(reordered.map((item) => item.id))); }
    catch (requestError) { setError(requestError.message || "Could not save the module order."); }
    finally { setBusyId(null); }
  }

  async function removeModule(module) {
    if (!window.confirm(`Delete “${module.title}”? This removes its sections, resources, test, and learner progress. Modules with application history must be deactivated instead.`)) return;
    setBusyId(module.id);
    setError("");
    try {
      await deleteTrainingModule(module.id);
      setModules((current) => current.filter((item) => item.id !== module.id));
      setNotice(`${module.title} was deleted.`);
    } catch (requestError) { setError(requestError.message || "Could not delete this module."); }
    finally { setBusyId(null); }
  }

  return (
    <div className="min-w-0">
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Content library</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">Training modules</h2><p className="mt-1 text-sm text-slate-500">Manage the learning sequence and every module’s content.</p></div><button type="button" disabled={loading || !listLoaded || Boolean(listError)} onClick={() => { setShowCreate(true); setForm(EMPTY_MODULE); setFormError(""); }} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-900/10"><Plus size={17} /> Add New Training Module</button></div>
      {listError && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert"><p className="font-semibold">The training list could not be refreshed.</p><p>{listError}</p><p className="mt-1">This does not mean your modules have been deleted. {listLoaded ? "Previously loaded modules are shown below; reload before making changes." : "The current list is unavailable."}</p><button type="button" onClick={loadModules} disabled={loading} className="mt-2 min-h-11 rounded-lg border border-amber-300 px-3 font-semibold disabled:opacity-50">Retry loading modules</button></div>}
      {error && <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</div>}
      {notice && <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{notice}</div>}
      {loading ? <div className="rounded-2xl border border-white/80 bg-white/75 p-10 text-center text-sm text-slate-500">Loading modules…</div> : <ol className="space-y-3">{modules.map((module, index) => <li key={module.id} className="flex min-w-0 flex-col gap-4 rounded-2xl border border-white/80 bg-white/80 p-4 shadow-lg shadow-blue-950/5 backdrop-blur sm:flex-row sm:items-center sm:p-5"><span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${module.is_active ? "bg-gradient-to-br from-blue-50 to-cyan-50 text-blue-700" : "bg-slate-100 text-slate-400"}`}><CourseIcon name={module.icon} /></span><div className="min-w-0 flex-1"><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Training {String(index + 1).padStart(2, "0")} · {module.slug}</p><h3 className="mt-1 break-words text-lg font-extrabold text-slate-900">{module.title}</h3><p className="mt-1 line-clamp-2 text-sm text-slate-500">{module.short_description || module.hero_description || "No short description added yet."}</p></div><div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500"><span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-2"><Clock3 size={13} /> {module.estimated_minutes} min</span><span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-2 text-indigo-700"><Layers3 size={13} /> {(module.resources || []).length + (module.sections || []).reduce((sum, section) => sum + (section.resources || []).length, 0)} resources</span><button type="button" role="switch" aria-checked={Boolean(module.is_active)} aria-label={`${module.is_active ? "Deactivate" : "Activate"} ${module.title}`} onClick={() => toggleActive(module)} disabled={Boolean(listError) || busyId === module.id} className={`min-h-10 rounded-full px-3 py-2 font-bold ${module.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{module.is_active ? "Active" : "Inactive"}</button></div><div className="flex flex-wrap items-center gap-1 border-t border-slate-100 pt-3 sm:border-0 sm:pt-0"><button type="button" onClick={() => moveModule(index, -1)} disabled={Boolean(listError) || busyId === module.id || index === 0} aria-label={`Move ${module.title} up`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-30"><ArrowUp size={17} /></button><button type="button" onClick={() => moveModule(index, 1)} disabled={Boolean(listError) || busyId === module.id || index === modules.length - 1} aria-label={`Move ${module.title} down`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-30"><ArrowDown size={17} /></button><Link href={`/admin/trainings/${module.id}`} className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100">Edit <ArrowRight size={14} /></Link><button type="button" onClick={() => removeModule(module)} disabled={Boolean(listError) || busyId === module.id} aria-label={`Delete ${module.title}`} className="flex h-10 w-10 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50 disabled:opacity-30"><Trash2 size={16} /></button></div></li>)}</ol>}
      {!loading && listLoaded && !listError && !modules.length && <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center text-sm text-slate-500">No modules yet. Add the first training module to get started.</div>}
      {showCreate && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowCreate(false); }}><section role="dialog" aria-modal="true" aria-labelledby="create-training-title" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/80 bg-white p-5 shadow-2xl sm:p-7"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">New content</p><h2 id="create-training-title" className="mt-1 text-2xl font-black text-slate-950">Add New Training Module</h2></div><button type="button" onClick={() => setShowCreate(false)} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100" aria-label="Close">×</button></div><form onSubmit={createModule} className="mt-5 grid gap-4 sm:grid-cols-2"><label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Title</span><input required maxLength={255} value={form.title} onChange={(event) => patchForm("title", event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Slug</span><input required maxLength={120} pattern={"[A-Za-z0-9_\\-]+"} value={form.slug} onChange={(event) => patchForm("slug", event.currentTarget.value.toLowerCase())} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /><span className="mt-1 block text-[11px] text-slate-400">Used in the learner URL. Use letters, numbers and hyphens.</span></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Icon</span><select value={form.icon} onChange={(event) => patchForm("icon", event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">{courseIconOptions.map((icon) => <option key={icon} value={icon}>{icon}</option>)}</select></label><label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Short description</span><textarea rows={3} maxLength={500} value={form.short_description} onChange={(event) => patchForm("short_description", event.currentTarget.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm leading-6" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Target time (minutes)</span><input type="number" required min="1" max="600" value={form.estimated_minutes} onChange={(event) => patchForm("estimated_minutes", Number(event.currentTarget.value) || 1)} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label>{formError && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 sm:col-span-2" role="alert">{formError}</p>}<div className="flex flex-col-reverse gap-2 pt-2 sm:col-span-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => setShowCreate(false)} className="min-h-11 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">Cancel</button><button type="submit" disabled={creating} className="min-h-11 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">{creating ? "Creating…" : "Create module"}</button></div></form></section></div>}
    </div>
  );
}
