"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, Clock3, FileText, Image as ImageIcon, LoaderCircle, Play, Plus, Save, Sparkles, Trash2, Upload, X } from "lucide-react";
import {
  createAdminTrainingTest, createTrainingQuestion, createTrainingResource, createTrainingSection,
  deleteAdminTrainingTest, deleteAdminTrainingTestById, deleteTrainingQuestion, deleteTrainingResource, deleteTrainingSection,
  generateAdminTrainingTest, getAdminModule, getAdminTrainingTest, getTrainingResources, importPdfQuestions,
  reorderTrainingQuestions,
  reorderTrainingResources, reorderTrainingSections, updateAdminTrainingTest, updateAdminTrainingTestById, updateTrainingModule,
  updateTrainingQuestion, updateTrainingResource, updateTrainingSection, uploadTrainingResource,
} from "@/lib/content";
import { courseIconOptions, CourseIcon } from "@/lib/icons";

const TABS = ["Basic Info", "Hero Section", "Sections", "Resources", "Test Section"];
const SECTION_TYPES = ["hero", "heading", "paragraph", "callout", "list"];
const QUESTION_TYPES = ["multiple_choice", "true_false", "short_answer"];

function updateFromEvent(event, setter, key, transform = (value) => value) {
  const value = transform(event.currentTarget.value);
  setter((current) => ({ ...current, [key]: value }));
}

function niceType(value) { return String(value || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }
function fileSize(bytes) { if (!bytes) return "0 B"; const units = ["B", "KB", "MB", "GB"]; const rank = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024))); return `${(bytes / (1024 ** rank)).toFixed(rank ? 1 : 0)} ${units[rank]}`; }

function StatusMessage({ message, error = false }) {
  if (!message) return null;
  return <p className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`} role={error ? "alert" : "status"}>{!error && <CheckCircle2 size={15} className="mr-1.5 inline" />}{message}</p>;
}

function SectionEditor({ moduleId, sections, setSections, onMessage }) {
  const [draft, setDraft] = useState({ title: "", content: "", section_type: "paragraph", callout_tone: "blue" });
  const [busy, setBusy] = useState(false);

  function patch(id, key, value) { setSections((current) => current.map((section) => section.id === id ? { ...section, [key]: value } : section)); }

  async function addSection(event) {
    event.preventDefault();
    setBusy(true); onMessage("");
    try {
      const created = await createTrainingSection(moduleId, draft);
      setSections((current) => [...current, created]);
      setDraft({ title: "", content: "", section_type: "paragraph", callout_tone: "blue" });
      onMessage("Section added.");
    } catch (error) { onMessage(error.message || "Could not add this section.", true); }
    finally { setBusy(false); }
  }

  async function saveSection(section) {
    setBusy(true); onMessage("");
    try {
      const saved = await updateTrainingSection(section.id, { title: section.title, content: section.content, section_type: section.section_type, callout_tone: section.callout_tone || "blue" });
      setSections((current) => current.map((item) => item.id === saved.id ? { ...item, ...saved } : item));
      onMessage(`“${saved.title}” saved.`);
    } catch (error) { onMessage(error.message || "Could not save this section.", true); }
    finally { setBusy(false); }
  }

  async function removeSection(section) {
    if (!window.confirm(`Delete the “${section.title}” section and its resources?`)) return;
    setBusy(true); onMessage("");
    try { await deleteTrainingSection(section.id); setSections((current) => current.filter((item) => item.id !== section.id)); onMessage("Section deleted."); }
    catch (error) { onMessage(error.message || "Could not delete this section.", true); }
    finally { setBusy(false); }
  }

  async function move(index, direction) {
    const next = [...sections]; const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setBusy(true); onMessage("");
    try { const saved = await reorderTrainingSections(moduleId, next.map((item) => item.id)); setSections(saved); onMessage("Section order saved."); }
    catch (error) { onMessage(error.message || "Could not reorder sections.", true); }
    finally { setBusy(false); }
  }

  return <div className="space-y-4">
    {sections.map((section, index) => <article key={section.id} className="rounded-2xl border border-slate-200 bg-white/85 p-4 shadow-sm sm:p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-start"><div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row"><label className="block min-w-0 flex-1"><span className="mb-1.5 block text-xs font-bold text-slate-600">Section title</span><input value={section.title || ""} maxLength={255} onChange={(event) => patch(section.id, "title", event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="block sm:w-52"><span className="mb-1.5 block text-xs font-bold text-slate-600">Content type</span><select value={section.section_type || "paragraph"} onChange={(event) => patch(section.id, "section_type", event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">{SECTION_TYPES.map((type) => <option key={type} value={type}>{niceType(type)}</option>)}</select></label>{section.section_type === "callout" && <label className="block sm:w-36"><span className="mb-1.5 block text-xs font-bold text-slate-600">Callout tone</span><select value={section.callout_tone || "blue"} onChange={(event) => patch(section.id, "callout_tone", event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="blue">Blue</option><option value="amber">Amber</option></select></label>}</div><div className="flex items-center gap-1 self-end sm:self-auto"><button type="button" onClick={() => move(index, -1)} disabled={busy || index === 0} aria-label={`Move ${section.title} up`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-30"><ArrowUp size={16} /></button><button type="button" onClick={() => move(index, 1)} disabled={busy || index === sections.length - 1} aria-label={`Move ${section.title} down`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-30"><ArrowDown size={16} /></button><button type="button" onClick={() => removeSection(section)} disabled={busy} aria-label={`Delete ${section.title}`} className="flex h-10 w-10 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50 disabled:opacity-30"><Trash2 size={16} /></button></div></div><label className="mt-4 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Content <span className="font-normal text-slate-400">(new lines become list items for list sections)</span></span><textarea rows={section.section_type === "list" ? 6 : 4} maxLength={20000} value={section.content || ""} onChange={(event) => patch(section.id, "content", event.currentTarget.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm leading-6" /></label><div className="mt-3 flex justify-end"><button type="button" onClick={() => saveSection(section)} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 disabled:opacity-50"><Save size={14} /> Save section</button></div></article>)}
    <form onSubmit={addSection} className="rounded-2xl border border-dashed border-blue-200 bg-blue-50/40 p-4 sm:p-5"><div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700"><Plus size={19} /></span><div><h3 className="font-extrabold text-slate-900">Add a content section</h3><p className="mt-1 text-xs leading-5 text-slate-500">Sections appear in the order shown. Use a heading, paragraph, blue/amber callout, or line-by-line list.</p></div></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Section title</span><input required maxLength={255} value={draft.title} onChange={(event) => updateFromEvent(event, setDraft, "title")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Content type</span><select value={draft.section_type} onChange={(event) => updateFromEvent(event, setDraft, "section_type")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">{SECTION_TYPES.map((type) => <option key={type} value={type}>{niceType(type)}</option>)}</select></label>{draft.section_type === "callout" && <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Callout tone</span><select value={draft.callout_tone} onChange={(event) => updateFromEvent(event, setDraft, "callout_tone")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="blue">Blue</option><option value="amber">Amber</option></select></label>}<label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Content</span><textarea rows={4} maxLength={20000} value={draft.content} onChange={(event) => updateFromEvent(event, setDraft, "content")} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6" /></label></div><button type="submit" disabled={busy} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Plus size={16} /> Add section</button></form>
  </div>;
}

function ResourceEditor({ moduleId, sections, resources, setResources, onMessage }) {
  const [type, setType] = useState("video");
  const [source, setSource] = useState("url");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState(null);
  const [sectionId, setSectionId] = useState("");
  const [duration, setDuration] = useState("");
  const [requiredMinutes, setRequiredMinutes] = useState("");
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState({});

  const sectionLabel = (id) => sections.find((section) => String(section.id) === String(id))?.title || "Main module";

  async function addResource(event) {
    event.preventDefault();
    setBusy(true); setProgress(0); onMessage("");
      try {
      const payload = { type, title: title.trim() || file?.name.replace(/\.[^.]+$/, "") || "Training resource", section_id: sectionId ? Number(sectionId) : null, required_minutes: Number(requiredMinutes) || 0, ...(type === "video" ? { duration_minutes: Number(duration) } : {}) };
      if (source === "url") {
        await createTrainingResource(moduleId, { ...payload, url: url.trim() });
      } else {
        await uploadTrainingResource({ moduleId, file, ...payload, durationMinutes: payload.duration_minutes, sectionId: payload.section_id, requiredMinutes: payload.required_minutes, onProgress: setProgress });
      }
      setTitle(""); setUrl(""); setFile(null); setDuration(""); setRequiredMinutes(""); setSectionId(""); setProgress(0);
      const refreshed = await getTrainingResources(moduleId); setResources(refreshed);
      onMessage(source === "upload" ? "Upload complete. Resource added to the sequence." : "Resource added to the sequence.");
    } catch (error) { onMessage(error.message || "Could not add this resource.", true); }
    finally { setBusy(false); }
  }

  function patchResource(id, key, value) {
    setEditing((current) => ({ ...current, [id]: { ...current[id], [key]: value } }));
    setResources((current) => current.map((resource) => resource.id === id ? { ...resource, [key]: value } : resource));
  }

  async function saveResource(resource) {
    const current = { ...resource, ...(editing[resource.id] || {}) };
    setBusy(true); onMessage("");
    try {
      const saved = await updateTrainingResource(resource.id, { title: current.title, section_id: current.section_id ? Number(current.section_id) : null, required_minutes: current.required_minutes !== undefined && current.required_minutes !== "" ? Number(current.required_minutes) : 0, ...(resource.source === "url" ? { url: current.url } : {}), ...(resource.type === "video" ? { duration_minutes: Number(current.duration_minutes) } : {}) });
      setResources((items) => items.map((item) => item.id === saved.id ? saved : item));
      setEditing((items) => { const next = { ...items }; delete next[resource.id]; return next; });
      onMessage(`“${saved.title}” saved.`);
    } catch (error) { onMessage(error.message || "Could not save this resource.", true); }
    finally { setBusy(false); }
  }

  async function removeResource(resource) {
    if (!window.confirm(`Delete “${resource.title}” from the training module?`)) return;
    setBusy(true); onMessage("");
    try { await deleteTrainingResource(resource.id); setResources((items) => items.filter((item) => item.id !== resource.id)); onMessage("Resource deleted."); }
    catch (error) { onMessage(error.message || "Could not delete this resource.", true); }
    finally { setBusy(false); }
  }

  async function moveResource(resource, direction) {
    const group = resources.filter((item) => (item.section_id || null) === (resource.section_id || null));
    const index = group.findIndex((item) => item.id === resource.id); const target = index + direction;
    if (target < 0 || target >= group.length) return;
    [group[index], group[target]] = [group[target], group[index]];
    setBusy(true); onMessage("");
    try { await reorderTrainingResources(moduleId, group.map((item) => item.id), resource.section_id || null); setResources(await getTrainingResources(moduleId)); onMessage("Resource order saved."); }
    catch (error) { onMessage(error.message || "Could not reorder resources.", true); }
    finally { setBusy(false); }
  }

  return <div className="space-y-4">
    <form onSubmit={addResource} className="rounded-2xl border border-blue-100 bg-white/90 p-4 shadow-sm sm:p-5"><div className="grid gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Resource type</span><select value={type} onChange={(event) => { const nextType = event.currentTarget.value; setType(nextType); setFile(null); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="video">Video</option><option value="pdf">PDF</option><option value="image">Image</option></select></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Source</span><select value={source} onChange={(event) => { setSource(event.currentTarget.value); setFile(null); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="url">External URL</option><option value="upload">Upload a file</option></select></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Display title</span><input value={title} onChange={(event) => setTitle(event.currentTarget.value)} maxLength={255} placeholder={file?.name || "e.g. Site visit overview"} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Add to section</span><select value={sectionId} onChange={(event) => setSectionId(event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Main module resources</option>{sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select></label>{type === "video" && <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Duration (minutes)</span><input type="number" required min="1" max="120" value={duration} onChange={(event) => setDuration(event.currentTarget.value)} placeholder="e.g. 12" className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /><span className="mt-1 block text-[11px] text-slate-400">Enter the duration manually (up to 120 minutes).</span></label>}
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Required learning time (minutes)</span><input type="number" min="0" max="600" value={requiredMinutes} onChange={(event) => setRequiredMinutes(event.currentTarget.value)} placeholder="0 = no requirement" className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /><span className="mt-1 block text-[11px] text-slate-400">Learners must spend this much time on the resource before the next one unlocks. 0 means no requirement.</span></label>{source === "url" ? <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Resource URL</span><input type="url" required value={url} onChange={(event) => setUrl(event.currentTarget.value)} placeholder="https://..." className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label> : <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Choose {type === "video" ? "MP4, WebM, or Ogg video" : type === "pdf" ? "PDF document" : "image"}</span><input type="file" required accept={type === "video" ? ".mp4,.webm,.ogg,.ogv,video/mp4,video/webm,video/ogg" : type === "pdf" ? ".pdf,application/pdf" : ".jpg,.jpeg,.png,.webp,.gif,.avif,image/*"} onChange={(event) => { const selectedFile = event.currentTarget.files?.[0] || null; setFile(selectedFile); if (selectedFile && !title) setTitle(selectedFile.name.replace(/\.[^.]+$/, "")); }} className="block min-h-11 w-full text-xs text-slate-500 file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-bold file:text-blue-700" /><p className="mt-1 text-[11px] leading-5 text-slate-400">Max 2048 MB. Files over 8 MB are sent in resumable-size 5 MB chunks. Keep this tab open until complete.</p>{file && <div className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600"><strong>Current file:</strong> {file.name} · {fileSize(file.size)}</div>}</label>}</div>{busy && source === "upload" && <div className="mt-4" role="status"><div className="flex justify-between text-xs font-semibold text-slate-600"><span>Uploading...</span><span>{progress}%</span></div><div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-blue-700 to-cyan-500 transition-all" style={{ width: `${progress}%` }} /></div></div>}<button type="submit" disabled={busy || (source === "upload" && !file)} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin" /> : source === "upload" ? <Upload size={16} /> : <Plus size={16} />}{busy ? "Please wait..." : "Add resource"}</button></form>
    {resources.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-5 py-10 text-center text-sm text-slate-500">No resources yet. Add a URL or upload a file above.</div> : <div className="space-y-3">{resources.map((resource) => { const values = { ...resource, ...(editing[resource.id] || {}) }; const group = resources.filter((item) => (item.section_id || null) === (resource.section_id || null)); const index = group.findIndex((item) => item.id === resource.id); const Icon = resource.type === "video" ? Play : resource.type === "pdf" ? FileText : ImageIcon; return <article key={resource.id} className="rounded-2xl border border-slate-200 bg-white/85 p-4 shadow-sm"><div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Icon size={18} /></span><div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{niceType(resource.type)} · {resource.source === "upload" ? "Uploaded file" : "External URL"} · {sectionLabel(resource.section_id)}</p><label className="mt-1 block"><span className="sr-only">Resource title</span><input value={values.title || ""} onChange={(event) => patchResource(resource.id, "title", event.currentTarget.value)} maxLength={255} className="min-h-10 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-800" /></label></div><div className="flex shrink-0 items-center gap-0.5"><button type="button" onClick={() => moveResource(resource, -1)} disabled={busy || index === 0} aria-label={`Move ${resource.title} up`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-30"><ArrowUp size={16} /></button><button type="button" onClick={() => moveResource(resource, 1)} disabled={busy || index === group.length - 1} aria-label={`Move ${resource.title} down`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-30"><ArrowDown size={16} /></button><button type="button" onClick={() => removeResource(resource)} disabled={busy} aria-label={`Delete ${resource.title}`} className="flex h-10 w-10 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50 disabled:opacity-30"><Trash2 size={16} /></button></div></div><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1 block text-[11px] font-bold text-slate-500">Section</span><select value={values.section_id || ""} onChange={(event) => patchResource(resource.id, "section_id", event.currentTarget.value ? Number(event.currentTarget.value) : null)} className="min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"><option value="">Main module resources</option>{sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select></label>{resource.type === "video" && <label className="block"><span className="mb-1 block text-[11px] font-bold text-slate-500">Duration (minutes)</span><input type="number" min="1" max="120" value={values.duration_minutes || ""} onChange={(event) => patchResource(resource.id, "duration_minutes", event.currentTarget.value ? Number(event.currentTarget.value) : null)} className="min-h-10 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></label>}<label className="block"><span className="mb-1 block text-[11px] font-bold text-slate-500">Required time (min)</span><input type="number" min="0" max="600" value={values.required_minutes ?? ""} onChange={(event) => patchResource(resource.id, "required_minutes", event.currentTarget.value === "" ? "" : Number(event.currentTarget.value))} className="min-h-10 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder="0" /></label>{resource.source === "url" && <label className="block sm:col-span-2"><span className="mb-1 block text-[11px] font-bold text-slate-500">URL</span><input type="url" value={values.url || ""} onChange={(event) => patchResource(resource.id, "url", event.currentTarget.value)} className="min-h-10 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></label>}</div><div className="mt-3 flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 truncate text-[11px] text-slate-400">{resource.file_path || resource.url}</span><button type="button" onClick={() => saveResource(resource)} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 disabled:opacity-50"><Save size={14} /> Save changes</button></div></article>; })}</div>}
  </div>;
}

function ImportPdfPanel({ moduleId, tests, setTests, onMessage }) {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [imported, setImported] = useState(null);
  const [targetTestId, setTargetTestId] = useState("");

  // Default the import target to the module-level test when one exists.
  useEffect(() => {
    if (!targetTestId && tests.length > 0) {
      const moduleTest = tests.find((t) => t.placement_type === "module") || tests[0];
      setTargetTestId(String(moduleTest.id));
    }
  }, [tests, targetTestId]);

  async function analyze() {
    if (!file) {
      onMessage("Choose a PDF file first.", true);
      return;
    }
    setBusy(true); onMessage(""); setImported(null);
    try {
      const result = await importPdfQuestions(moduleId, file);
      const questions = result.questions || [];
      setImported(questions);
      onMessage(`${questions.length} question(s) detected. Review them, then add to a test.`);
    } catch (error) {
      onMessage(error.message || "Could not analyze the PDF.", true);
    } finally {
      setBusy(false);
    }
  }

  function addToTest() {
    if (!imported || imported.length === 0) return;
    const testId = Number(targetTestId);
    if (!testId) {
      onMessage("Create or select a test to add the questions to.", true);
      return;
    }
    const target = tests.find((t) => t.id === testId);
    if (!target) {
      onMessage("That test no longer exists.", true);
      return;
    }
    // Append the imported questions to the target test's existing questions.
    // Preserve answer_determined so the admin knows which answers need review.
    const baseSort = (target.questions || []).length;
    const newQuestions = imported.map((q, i) => ({
      id: `import-${Date.now()}-${i}`,
      question: q.question,
      question_type: q.question_type,
      options: q.options,
      correct_answer: q.correct_answer,
      answer_determined: q.answer_determined,
      points: 1,
      sort_order: baseSort + i + 1,
    }));
    setTests((current) => current.map((t) => t.id === testId
      ? { ...t, questions: [...(t.questions || []), ...newQuestions] }
      : t));
    onMessage(`${newQuestions.length} question(s) added to “${target.title}”. Save the test to keep them.`);
    setImported(null);
    setFile(null);
  }

  return (
    <section className="mt-6 rounded-2xl border border-violet-200 bg-violet-50/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-violet-700">Import from PDF</p>
          <p className="mt-1 text-sm text-slate-600">Upload a PDF of MCQs. The system extracts the text, detects every question and its options, and fills them in for review.</p>
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">PDF document</span>
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={(event) => { setFile(event.currentTarget.files?.[0] || null); setImported(null); }}
              className="block min-h-11 w-full text-xs text-slate-500 file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-violet-50 file:px-3 file:py-2 file:text-xs file:font-bold file:text-violet-700"
            />
            {file && <p className="mt-1 text-[11px] text-slate-500">Selected: {file.name}</p>}
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={analyze} disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
              {busy ? <LoaderCircle size={16} className="animate-spin" /> : <FileText size={16} />}
              {busy ? "Analyzing…" : "Analyze PDF"}
            </button>
            {imported && <button type="button" onClick={addToTest} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-2.5 text-sm font-bold text-emerald-700">Add to test</button>}
          </div>
        </div>
        <div>
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">Add imported questions to</span>
            <select value={targetTestId} onChange={(event) => setTargetTestId(event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
              <option value="">Select a test…</option>
              {tests.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </label>
          {imported && (
            <div className="mt-3 max-h-72 space-y-2 overflow-auto rounded-xl border border-slate-200 bg-white/70 p-3">
              {imported.map((q, i) => (
                <div key={i} className="rounded-lg bg-slate-50/80 p-2.5">
                  <p className="text-xs font-bold text-slate-700">{i + 1}. {q.question}</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {q.question_type === "true_false" ? "True / False" : (q.options || []).join(" · ")}
                  </p>
                  <p className={`mt-1 text-[10px] font-bold ${q.answer_determined ? "text-emerald-600" : "text-amber-600"}`}>
                    {q.answer_determined ? `Answer detected: ${q.correct_answer}` : "Answer not detected — review and set before saving"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function QuestionEditor({ moduleId, test, setTest, onMessage }) {
  const questions = test?.questions || [];
  const [busy, setBusy] = useState(false);
  const [savingId, setSavingId] = useState(null);

  function patch(id, key, value) { setTest((current) => ({ ...current, questions: current.questions.map((question) => question.id === id ? { ...question, [key]: value } : question) })); }

  async function addQuestion() {
    setBusy(true); onMessage("");
    try {
      const question = await createTrainingQuestion(moduleId, { question: "New question", question_type: "multiple_choice", options: ["Option 1", "Option 2"], correct_answer: "Option 1", points: 1 });
      setTest((current) => ({ ...current, questions: [...(current.questions || []), question] }));
      onMessage("Question added. Edit it and save your changes.");
    } catch (error) { onMessage(error.message || "Could not add a question.", true); }
    finally { setBusy(false); }
  }

  async function saveQuestion(question) {
    setSavingId(question.id); onMessage("");
    const payload = { question: question.question, question_type: question.question_type, options: question.question_type === "multiple_choice" ? question.options : undefined, correct_answer: question.correct_answer, points: Number(question.points) || 1, sort_order: question.sort_order };
    try {
      const saved = await updateTrainingQuestion(question.id, payload);
      setTest((current) => ({ ...current, questions: current.questions.map((item) => item.id === saved.id ? saved : item) }));
      onMessage("Question saved.");
    } catch (error) { onMessage(error.message || "Could not save this question.", true); }
    finally { setSavingId(null); }
  }

  async function removeQuestion(question) {
    if (!window.confirm("Delete this question?")) return;
    setBusy(true); onMessage("");
    try { await deleteTrainingQuestion(question.id); setTest((current) => ({ ...current, questions: current.questions.filter((item) => item.id !== question.id) })); onMessage("Question deleted."); }
    catch (error) { onMessage(error.message || "Could not delete this question.", true); }
    finally { setBusy(false); }
  }

  async function move(index, direction) {
    const next = [...questions]; const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setBusy(true); onMessage("");
    try { const updatedTest = await reorderTrainingQuestions(test.id, next.map((item) => item.id)); setTest(updatedTest); onMessage("Question order saved."); }
    catch (error) { onMessage(error.message || "Could not reorder questions.", true); }
    finally { setBusy(false); }
  }

  return <div className="mt-5 space-y-4">{questions.map((question, index) => <fieldset key={question.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5"><legend className="sr-only">Question {index + 1}</legend><div className="flex flex-col gap-3 sm:flex-row sm:items-center"><p className="flex-1 text-xs font-bold uppercase tracking-wide text-slate-400">Question {index + 1}</p><div className="flex items-center gap-1"><button type="button" onClick={() => move(index, -1)} disabled={busy || index === 0} aria-label={`Move question ${index + 1} up`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-white disabled:opacity-30"><ArrowUp size={16} /></button><button type="button" onClick={() => move(index, 1)} disabled={busy || index === questions.length - 1} aria-label={`Move question ${index + 1} down`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-white disabled:opacity-30"><ArrowDown size={16} /></button><button type="button" onClick={() => removeQuestion(question)} disabled={busy} aria-label={`Delete question ${index + 1}`} className="flex h-10 w-10 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50 disabled:opacity-30"><Trash2 size={16} /></button></div></div><label className="mt-3 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Question text</span><textarea rows={2} maxLength={2000} value={question.question || ""} onChange={(event) => patch(question.id, "question", event.currentTarget.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6" /></label><div className="mt-3 grid gap-3 sm:grid-cols-[1fr_180px]"><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Question type</span><select value={question.question_type} onChange={(event) => { const type = event.currentTarget.value; const defaults = type === "true_false" ? { options: ["True", "False"], correct_answer: "True" } : type === "short_answer" ? { options: null, correct_answer: "" } : { options: ["Option 1", "Option 2"], correct_answer: "Option 1" }; setTest((current) => ({ ...current, questions: current.questions.map((item) => item.id === question.id ? { ...item, question_type: type, ...defaults } : item) })); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">{QUESTION_TYPES.map((type) => <option key={type} value={type}>{niceType(type)}</option>)}</select></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Points</span><input type="number" min="1" max="100" value={question.points || 1} onChange={(event) => patch(question.id, "points", Number(event.currentTarget.value) || 1)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label></div>{question.question_type === "multiple_choice" && <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-slate-600">Options</p><button type="button" onClick={() => patch(question.id, "options", [...(question.options || []), `Option ${(question.options || []).length + 1}`])} disabled={(question.options || []).length >= 10} className="min-h-9 rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 disabled:opacity-40">Add option</button></div><div className="mt-2 space-y-2">{(question.options || []).map((option, optionIndex) => <div key={`${question.id}-${optionIndex}`} className="flex items-center gap-2"><input value={option} onChange={(event) => { const value = event.currentTarget.value; const next = [...question.options]; next[optionIndex] = value; patch(question.id, "options", next); }} className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" /><button type="button" onClick={() => patch(question.id, "options", question.options.filter((_, i) => i !== optionIndex))} disabled={question.options.length <= 2} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-30" aria-label={`Remove option ${optionIndex + 1}`}><X size={15} /></button></div>)}</div><label className="mt-3 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Correct option</span><select value={question.correct_answer || ""} onChange={(event) => patch(question.id, "correct_answer", event.currentTarget.value)} className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm">{(question.options || []).map((option, i) => <option key={`${i}-${option}`} value={option}>{option || `Option ${i + 1}`}</option>)}</select></label></div>}{question.question_type === "true_false" && <label className="mt-3 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Correct answer</span><select value={question.correct_answer || "True"} onChange={(event) => patch(question.id, "correct_answer", event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option>True</option><option>False</option></select></label>}{question.question_type === "short_answer" && <label className="mt-3 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Expected answer</span><input value={question.correct_answer || ""} onChange={(event) => patch(question.id, "correct_answer", event.currentTarget.value)} maxLength={2000} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>}<div className="mt-3 flex justify-end"><button type="button" onClick={() => saveQuestion(question)} disabled={savingId === question.id || busy} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 disabled:opacity-50">{savingId === question.id ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />} Save question</button></div></fieldset>)}<button type="button" onClick={addQuestion} disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-700 disabled:opacity-50"><Plus size={16} /> Add question</button></div>;
}

export default function TrainingEditor({ identifier }) {
  const [module, setModule] = useState(null);
  const [sections, setSections] = useState([]);
  const [resources, setResources] = useState([]);
  const [tests, setTests] = useState([]);
  const [tab, setTab] = useState(TABS[0]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [editingTestId, setEditingTestId] = useState(null);
  const [newTest, setNewTest] = useState({ title: "", description: "", pass_percentage: 70, placement_type: "module", resource_id: "", answer_lock_mode: "changeable" });

  const showMessage = useCallback((message, isError = false) => { setNotice(message); setNoticeError(isError); }, []);

  const load = useCallback(async () => {
    setError("");
    try {
      const item = await getAdminModule(identifier);
      if (!item?.id) throw new Error("The training module could not be found.");
      const [allResources, testData] = await Promise.all([getTrainingResources(item.id), getAdminTrainingTest(item.id)]);
      setModule(item);
      setSections(item.sections || []);
      setResources(allResources);
      setTests(testData.tests || []);
      setNewTest({ title: `${item.title} test`, description: "", pass_percentage: 70, placement_type: "module", resource_id: "", answer_lock_mode: "changeable" });
    } catch (requestError) { setError(requestError.message || "Could not load the training editor."); }
    finally { setLoading(false); }
  }, [identifier]);

  useEffect(() => { load(); }, [load]);

  async function saveModule(fields) {
    setSaving(true); showMessage("");
    try {
      const updated = await updateTrainingModule(module.id, fields);
      setModule((current) => ({ ...current, ...updated }));
      showMessage("Module settings saved.");
    } catch (requestError) { showMessage(requestError.message || "Could not save module settings.", true); }
    finally { setSaving(false); }
  }

  async function saveTest(event) {
    event.preventDefault();
    const editing = tests.find((t) => t.id === editingTestId);
    if (!editing) return;
    setTestBusy(true); showMessage("");
    try {
      const payload = { title: editing.title, description: editing.description, pass_percentage: Number(editing.pass_percentage) || 70 };
      if (editing.answer_lock_mode) payload.answer_lock_mode = editing.answer_lock_mode;
      if (editing.placement_type) payload.placement_type = editing.placement_type;
      if (editing.placement_type === "resource") payload.resource_id = editing.resource_id ? Number(editing.resource_id) : null;
      if (editing.placement_type !== "resource") payload.resource_id = null;
      const saved = editing.placement_type === "module"
        ? await updateAdminTrainingTest(module.id, payload)
        : await updateAdminTrainingTestById(editing.id, payload);
      setTests((current) => current.map((t) => t.id === saved.id ? saved : t));
      showMessage("Test settings saved.");
    } catch (requestError) { showMessage(requestError.message || "Could not save test settings.", true); }
    finally { setTestBusy(false); }
  }

  async function createTest(event) {
    event.preventDefault();
    setTestBusy(true); showMessage("");
    try {
      const payload = { ...newTest, pass_percentage: Number(newTest.pass_percentage) || 70 };
      if (newTest.placement_type === "resource") payload.resource_id = newTest.resource_id ? Number(newTest.resource_id) : null;
      const created = await createAdminTrainingTest(module.id, payload);
      setTests((current) => [...current, created]);
      setNewTest({ title: `${module.title} test`, description: "", pass_percentage: 70, placement_type: "module", resource_id: "", answer_lock_mode: "changeable" });
      showMessage("Test created. Add questions below.");
    } catch (requestError) { showMessage(requestError.message || "Could not create the test.", true); }
    finally { setTestBusy(false); }
  }

  async function generateTest(event) {
    event.preventDefault();
    setTestBusy(true); showMessage("");
    try {
      const payload = {
        title: newTest.title || `${module.title} test`,
        placement_type: newTest.placement_type,
        count: 5,
        question_type: "multiple_choice",
        pass_percentage: Number(newTest.pass_percentage) || 70,
      };
      if (newTest.answer_lock_mode) payload.answer_lock_mode = newTest.answer_lock_mode;
      if (newTest.placement_type === "resource") payload.resource_id = newTest.resource_id ? Number(newTest.resource_id) : null;
      const created = await generateAdminTrainingTest(module.id, payload);
      setTests((current) => [...current, created]);
      setNewTest({ title: `${module.title} test`, description: "", pass_percentage: 70, placement_type: "module", resource_id: "", answer_lock_mode: "changeable" });
      showMessage("Test generated from this module's content. Review the questions below.");
    } catch (requestError) { showMessage(requestError.message || "Could not generate the test.", true); }
    finally { setTestBusy(false); }
  }

  async function removeTest(testToRemove) {
    if (!window.confirm(`Delete “${testToRemove.title}” and every question in it?`)) return;
    setTestBusy(true); showMessage("");
    try {
      if (testToRemove.placement_type === "module") await deleteAdminTrainingTest(module.id);
      else await deleteAdminTrainingTestById(testToRemove.id);
      setTests((current) => current.filter((t) => t.id !== testToRemove.id));
      showMessage("Test deleted.");
    } catch (requestError) { showMessage(requestError.message || "Could not delete the test.", true); }
    finally { setTestBusy(false); }
  }

  if (loading) return <div className="rounded-2xl border border-white/80 bg-white/75 p-8 text-sm text-slate-500">Loading training editor...</div>;
  if (!module) return <div className="space-y-4"><Link href="/admin/trainings" className="text-sm font-semibold text-blue-700 hover:underline">← All trainings</Link><div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700" role="alert">{error || "Training module not found."}</div></div>;

  const sectionContent = <SectionEditor moduleId={module.id} sections={sections} setSections={setSections} onMessage={showMessage} />;
  const resourceContent = <ResourceEditor moduleId={module.id} sections={sections} resources={resources} setResources={setResources} onMessage={showMessage} />;

  return <div className="min-w-0 space-y-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><Link href="/admin/trainings" className="text-sm font-semibold text-blue-700 hover:underline">← All trainings</Link><div className="mt-3 flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><CourseIcon name={module.icon} className="h-5 w-5" /></span><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Training editor</p><h2 className="break-words text-2xl font-black tracking-tight text-slate-950">{module.title}</h2></div></div></div><span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600"><Clock3 size={13} /> {module.estimated_minutes} min</span></div>
    <StatusMessage message={error} error />
    <StatusMessage message={notice} error={noticeError} />
    <div className="overflow-x-auto rounded-2xl border border-white/80 bg-white/70 p-1.5 shadow-sm backdrop-blur" role="tablist" aria-label="Training editor sections">{TABS.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`mr-1 min-h-10 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${tab === item ? "bg-gradient-to-r from-blue-700 to-cyan-500 text-white shadow" : "text-slate-600 hover:bg-blue-50 hover:text-blue-700"}`}>{item}</button>)}</div>

    {tab === "Basic Info" && <section className="rounded-2xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 backdrop-blur sm:p-7"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Module settings</p><h3 className="mt-1 text-xl font-black text-slate-950">Basic information</h3></div><form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); saveModule({ title: module.title, slug: module.slug, icon: module.icon, short_description: module.short_description, estimated_minutes: Number(module.estimated_minutes), sort_order: Number(module.sort_order), is_active: Boolean(module.is_active) }); }}><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Title</span><input required maxLength={255} value={module.title || ""} onChange={(event) => updateFromEvent(event, setModule, "title")} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Slug</span><input required pattern={"[A-Za-z0-9_\\-]+"} maxLength={120} value={module.slug || ""} onChange={(event) => updateFromEvent(event, setModule, "slug", (value) => value.toLowerCase())} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /><span className="mt-1 block text-[11px] text-slate-400">Learner URL: /training/{module.slug}</span></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Icon</span><select value={module.icon || "book-open-check"} onChange={(event) => updateFromEvent(event, setModule, "icon")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">{courseIconOptions.map((icon) => <option key={icon} value={icon}>{icon}</option>)}</select></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Estimated time (minutes)</span><input type="number" min="1" max="600" required value={module.estimated_minutes || 15} onChange={(event) => updateFromEvent(event, setModule, "estimated_minutes", (value) => Number(value) || 1)} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Sort order</span><input type="number" min="0" max="10000" value={module.sort_order ?? 0} onChange={(event) => updateFromEvent(event, setModule, "sort_order", (value) => Number(value) || 0)} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Short description</span><textarea rows={3} maxLength={500} value={module.short_description || ""} onChange={(event) => updateFromEvent(event, setModule, "short_description")} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm leading-6" /></label><div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between"><label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-slate-700"><input type="checkbox" checked={Boolean(module.is_active)} onChange={(event) => { const isActive = event.currentTarget.checked; setModule((current) => ({ ...current, is_active: isActive })); }} className="h-5 w-5 accent-blue-700" /> Module is active</label><button type="submit" disabled={saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{saving ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />} Save Basic Info</button></div></form></section>}

    {tab === "Hero Section" && <section className="rounded-2xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 backdrop-blur sm:p-7"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Learner introduction</p><h3 className="mt-1 text-xl font-black text-slate-950">Hero Section</h3><p className="mt-2 text-sm leading-6 text-slate-500">This is shown at the top of the training page, alongside the module title and time progress.</p><form className="mt-5 space-y-4" onSubmit={(event) => { event.preventDefault(); saveModule({ hero_heading: module.hero_heading || null, hero_description: module.hero_description || null }); }}><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Hero heading</span><input maxLength={255} value={module.hero_heading || ""} onChange={(event) => updateFromEvent(event, setModule, "hero_heading")} placeholder={module.title} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Hero description</span><textarea rows={5} maxLength={4000} value={module.hero_description || ""} onChange={(event) => updateFromEvent(event, setModule, "hero_description")} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm leading-6" /></label><button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{saving ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />} Save Hero Section</button></form></section>}

    {tab === "Sections" && <section className="rounded-2xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 backdrop-blur sm:p-7"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Ordered learning content</p><h3 className="mt-1 text-xl font-black text-slate-950">Sections</h3><p className="mt-2 text-sm leading-6 text-slate-500">Add, edit, delete, and reorder the rich-content blocks learners see.</p><div className="mt-5">{sectionContent}</div></section>}

    {tab === "Resources" && <section className="rounded-2xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 backdrop-blur sm:p-7"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Media and downloads</p><h3 className="mt-1 text-xl font-black text-slate-950">Resources</h3><p className="mt-2 text-sm leading-6 text-slate-500">Add a URL or upload a video, PDF, or image. Drag-free up/down controls set the learner sequence.</p><div className="mt-5">{resourceContent}</div><p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900"><strong>Large uploads:</strong> files larger than 8 MB use 5 MB chunks. Keep this page open until the upload completes; interrupted uploads can be restarted.</p></section>}

    {tab === "Test Section" && <section className="rounded-2xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 backdrop-blur sm:p-7"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Module assessment</p><h3 className="mt-1 text-xl font-black text-slate-950">Test Section</h3><p className="mt-2 text-sm leading-6 text-slate-500">Tests are fully customizable. Place a test after this module, after all modules, or after a specific video or PDF. The module-level test is required to unlock the next training along with the module time requirement.</p>
      <form onSubmit={createTest} className="mt-5 grid gap-4 rounded-2xl border border-dashed border-blue-200 bg-blue-50/40 p-4 sm:grid-cols-2 sm:p-5">
        <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Test title</span><input required maxLength={255} value={newTest.title} onChange={(event) => updateFromEvent(event, setNewTest, "title")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
        <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Description (optional)</span><textarea rows={3} value={newTest.description} onChange={(event) => updateFromEvent(event, setNewTest, "description")} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6" /></label>
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Placement</span><select value={newTest.placement_type} onChange={(event) => setNewTest((current) => ({ ...current, placement_type: event.currentTarget.value, resource_id: "" }))} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="module">After this module</option><option value="final">After all modules</option><option value="resource">After a specific video / PDF</option></select></label>
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Pass percentage</span><input type="number" required min="1" max="100" value={newTest.pass_percentage} onChange={(event) => updateFromEvent(event, setNewTest, "pass_percentage", (value) => Number(value) || 70)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Answer selection</span><select value={newTest.answer_lock_mode || "changeable"} onChange={(event) => setNewTest((current) => ({ ...current, answer_lock_mode: event.currentTarget.value }))} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="changeable">Changeable (until submit)</option><option value="lock">One-time selection (locked)</option></select></label>
        {newTest.placement_type === "resource" && <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Choose the video or PDF this test appears after</span><select value={newTest.resource_id} onChange={(event) => setNewTest((current) => ({ ...current, resource_id: event.currentTarget.value }))} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Select a resource...</option>{resources.filter((r) => r.type !== "image").map((r) => <option key={r.id} value={r.id}>{r.title} ({r.type})</option>)}</select></label>}
        <div className="mt-auto flex flex-wrap gap-2"><button type="submit" disabled={testBusy} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Plus size={16} /> Create test</button><button type="button" onClick={generateTest} disabled={testBusy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-5 py-2.5 text-sm font-bold text-violet-700 disabled:opacity-50" title="Auto-generate questions from this module's content (needs an AI API key on the backend)"><Sparkles size={16} /> Generate with AI</button></div>
      </form>
      <ImportPdfPanel moduleId={module.id} tests={tests} setTests={setTests} onMessage={showMessage} />

      {tests.length === 0 && <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white/60 px-5 py-8 text-center text-sm text-slate-500">No tests yet. Create one above.</div>}
      {tests.map((test) => <div key={test.id} className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h4 className="font-extrabold text-slate-900">{test.title}</h4><span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700">{test.placement_type === "module" ? "After this module" : test.placement_type === "final" ? "After all modules" : "After a resource"}</span></div>
        <form onSubmit={saveTest} className="grid gap-4 sm:grid-cols-2" onChange={() => setEditingTestId(test.id)}>
          <input type="hidden" value={editingTestId === test.id ? test.id : ""} readOnly />
          <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Test title</span><input required maxLength={255} value={test.title} onChange={(event) => setTests((current) => current.map((t) => t.id === test.id ? { ...t, title: event.currentTarget.value } : t))} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
          <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Description</span><textarea rows={3} value={test.description || ""} onChange={(event) => setTests((current) => current.map((t) => t.id === test.id ? { ...t, description: event.currentTarget.value } : t))} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6" /></label>
          <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Placement</span><select value={test.placement_type} disabled={test.placement_type === "module"} onChange={(event) => setTests((current) => current.map((t) => t.id === test.id ? { ...t, placement_type: event.currentTarget.value, resource_id: event.currentTarget.value === "resource" ? (t.resource_id || "") : null } : t))} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="module">After this module</option><option value="final">After all modules</option><option value="resource">After a specific video / PDF</option></select></label>
          <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Pass percentage</span><input type="number" required min="1" max="100" value={test.pass_percentage} onChange={(event) => setTests((current) => current.map((t) => t.id === test.id ? { ...t, pass_percentage: Number(event.currentTarget.value) || 1 } : t))} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
          <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Answer selection</span><select value={test.answer_lock_mode || "changeable"} onChange={(event) => setTests((current) => current.map((t) => t.id === test.id ? { ...t, answer_lock_mode: event.currentTarget.value } : t))} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="changeable">Changeable (until submit)</option><option value="lock">One-time selection (locked)</option></select></label>
          {test.placement_type === "resource" && <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Appears after</span><select value={test.resource_id || ""} onChange={(event) => setTests((current) => current.map((t) => t.id === test.id ? { ...t, resource_id: event.currentTarget.value ? Number(event.currentTarget.value) : null } : t))} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Select a resource...</option>{resources.filter((r) => r.type !== "image").map((r) => <option key={r.id} value={r.id}>{r.title} ({r.type})</option>)}</select></label>}
          <div className="flex flex-wrap items-end justify-between gap-2 sm:col-span-2"><div className="flex gap-2"><button type="submit" disabled={testBusy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Save size={15} /> Save test</button><button type="button" onClick={() => removeTest(test)} disabled={testBusy} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 disabled:opacity-50"><Trash2 size={15} /> Delete</button></div></div>
        </form>
        <div className="mt-4"><QuestionEditor moduleId={module.id} test={test} setTest={(updater) => setTests((current) => current.map((t) => t.id === test.id ? (typeof updater === "function" ? updater(t) : updater) : t))} onMessage={showMessage} /></div>
      </div>)}
    </section>}
  </div>;
}
