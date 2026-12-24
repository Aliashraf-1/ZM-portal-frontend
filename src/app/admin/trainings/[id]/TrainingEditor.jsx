"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, Clock3, FileText, History, Image as ImageIcon, LoaderCircle, Play, Plus, Save, Sparkles, Trash2, Upload, X } from "lucide-react";
import {
  createAdminTrainingTest, createTrainingQuestion, createTrainingResource, createTrainingSection,
  deleteAdminQuizQuestion, deleteAdminTrainingTest, deleteTrainingQuestion, deleteTrainingResource, deleteTrainingSection,
  generateAdminQuiz, generateTrainingTestQuestions, getAdminModule, getAdminQuiz, getAdminTrainingTest,
  getAdminTrainingTestAttempts, getTrainingResources, publishAdminQuiz, publishAdminTrainingTest,
  reorderTrainingQuestions, reorderTrainingResources, reorderTrainingSections, saveAdminQuiz,
  unpublishAdminQuiz, unpublishAdminTrainingTest, updateAdminTrainingTest, updateTrainingModule,
  updateTrainingQuestion, updateTrainingResource, updateTrainingSection, uploadTrainingResource,
} from "@/lib/content";
import { courseIconOptions, CourseIcon } from "@/lib/icons";

const TABS = ["Basic Info", "Hero Section", "Sections", "Resources", "Test Section", "Application Quiz"];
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
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState({});

  const sectionLabel = (id) => sections.find((section) => String(section.id) === String(id))?.title || "Main module";

  async function addResource(event) {
    event.preventDefault();
    setBusy(true); setProgress(0); onMessage("");
    try {
      const payload = { type, title: title.trim() || file?.name.replace(/\.[^.]+$/, "") || "Training resource", section_id: sectionId ? Number(sectionId) : null, ...(type !== "image" ? { duration_minutes: Number(duration) } : {}) };
      if (source === "url") {
        await createTrainingResource(moduleId, { ...payload, url: url.trim() });
      } else {
        await uploadTrainingResource({ moduleId, file, ...payload, durationMinutes: payload.duration_minutes, sectionId: payload.section_id, onProgress: setProgress });
      }
      setTitle(""); setUrl(""); setFile(null); setDuration(""); setSectionId(""); setProgress(0);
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
      const saved = await updateTrainingResource(resource.id, { title: current.title, section_id: current.section_id ? Number(current.section_id) : null, ...(resource.source === "url" ? { url: current.url } : {}), ...(resource.type !== "image" ? { duration_minutes: Number(current.duration_minutes) } : {}), ...(resource.type !== "image" ? { transcript_text: current.transcript_text || null } : {}) });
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
    <form onSubmit={addResource} className="rounded-2xl border border-blue-100 bg-white/90 p-4 shadow-sm sm:p-5"><div className="grid gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Resource type</span><select value={type} onChange={(event) => { const nextType = event.currentTarget.value; setType(nextType); setFile(null); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="video">Video</option><option value="pdf">PDF</option><option value="image">Image</option></select></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Source</span><select value={source} onChange={(event) => { setSource(event.currentTarget.value); setFile(null); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="url">External URL</option><option value="upload">Upload a file</option></select></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Display title</span><input value={title} onChange={(event) => setTitle(event.currentTarget.value)} maxLength={255} placeholder={file?.name || "e.g. Site visit overview"} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Add to section</span><select value={sectionId} onChange={(event) => setSectionId(event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Main module resources</option>{sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select></label>{type !== "image" && <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Required learning time (minutes)</span><input type="number" required min="1" max="600" value={duration} onChange={(event) => setDuration(event.currentTarget.value)} placeholder="e.g. 12" className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /><span className="mt-1 block text-[11px] text-slate-400">Required learner study time for this PDF or video (up to 600 minutes).</span></label>}{source === "url" ? <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Resource URL</span><input type="url" required value={url} onChange={(event) => setUrl(event.currentTarget.value)} placeholder="https://…" className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label> : <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Choose {type === "video" ? "MP4, WebM, or Ogg video" : type === "pdf" ? "PDF document" : "image"}</span><input type="file" required accept={type === "video" ? ".mp4,.webm,.ogg,.ogv,video/mp4,video/webm,video/ogg" : type === "pdf" ? ".pdf,application/pdf" : ".jpg,.jpeg,.png,.webp,.gif,.avif,image/*"} onChange={(event) => { const selectedFile = event.currentTarget.files?.[0] || null; setFile(selectedFile); if (selectedFile && !title) setTitle(selectedFile.name.replace(/\.[^.]+$/, "")); }} className="block min-h-11 w-full text-xs text-slate-500 file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-bold file:text-blue-700" /><p className="mt-1 text-[11px] leading-5 text-slate-400">Max 2048 MB. Files over 8 MB are sent in resumable-size 5 MB chunks. Keep this tab open until complete.</p>{file && <div className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600"><strong>Current file:</strong> {file.name} · {fileSize(file.size)}</div>}</label>}</div>{busy && source === "upload" && <div className="mt-4" role="status"><div className="flex justify-between text-xs font-semibold text-slate-600"><span>Uploading…</span><span>{progress}%</span></div><div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-blue-700 to-cyan-500 transition-all" style={{ width: `${progress}%` }} /></div></div>}<button type="submit" disabled={busy || (source === "upload" && !file)} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin" /> : source === "upload" ? <Upload size={16} /> : <Plus size={16} />}{busy ? "Please wait…" : "Add resource"}</button></form>
    {resources.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-5 py-10 text-center text-sm text-slate-500">No resources yet. Add a URL or upload a file above.</div> : <div className="space-y-3">{resources.map((resource) => { const values = { ...resource, ...(editing[resource.id] || {}) }; const group = resources.filter((item) => (item.section_id || null) === (resource.section_id || null)); const index = group.findIndex((item) => item.id === resource.id); const Icon = resource.type === "video" ? Play : resource.type === "pdf" ? FileText : ImageIcon; return <article key={resource.id} className="rounded-2xl border border-slate-200 bg-white/85 p-4 shadow-sm"><div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Icon size={18} /></span><div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{niceType(resource.type)} · {resource.source === "upload" ? "Uploaded file" : "External URL"} · {sectionLabel(resource.section_id)}</p><label className="mt-1 block"><span className="sr-only">Resource title</span><input value={values.title || ""} onChange={(event) => patchResource(resource.id, "title", event.currentTarget.value)} maxLength={255} className="min-h-10 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-800" /></label></div><div className="flex shrink-0 items-center gap-0.5"><button type="button" onClick={() => moveResource(resource, -1)} disabled={busy || index === 0} aria-label={`Move ${resource.title} up`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-30"><ArrowUp size={16} /></button><button type="button" onClick={() => moveResource(resource, 1)} disabled={busy || index === group.length - 1} aria-label={`Move ${resource.title} down`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-30"><ArrowDown size={16} /></button><button type="button" onClick={() => removeResource(resource)} disabled={busy} aria-label={`Delete ${resource.title}`} className="flex h-10 w-10 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50 disabled:opacity-30"><Trash2 size={16} /></button></div></div><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1 block text-[11px] font-bold text-slate-500">Section</span><select value={values.section_id || ""} onChange={(event) => patchResource(resource.id, "section_id", event.currentTarget.value ? Number(event.currentTarget.value) : null)} className="min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"><option value="">Main module resources</option>{sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select></label>{resource.type !== "image" && <label className="block"><span className="mb-1 block text-[11px] font-bold text-slate-500">Required learning time (minutes)</span><input type="number" min="1" max="600" value={values.duration_minutes || ""} onChange={(event) => patchResource(resource.id, "duration_minutes", event.currentTarget.value ? Number(event.currentTarget.value) : null)} className="min-h-10 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></label>}{resource.source === "url" && <label className="block sm:col-span-2"><span className="mb-1 block text-[11px] font-bold text-slate-500">URL</span><input type="url" value={values.url || ""} onChange={(event) => patchResource(resource.id, "url", event.currentTarget.value)} className="min-h-10 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></label>}</div>{resource.type !== "image" && <label className="mt-3 block"><span className="mb-1 block text-[11px] font-bold text-slate-500">Transcript / source text (optional)</span><textarea rows={4} maxLength={100000} value={values.transcript_text || ""} onChange={(event) => patchResource(resource.id, "transcript_text", event.currentTarget.value)} placeholder={resource.type === "pdf" ? "Leave blank to try server-side PDF text extraction when generating questions." : "Paste a video transcript to use as the source for generated questions."} className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm leading-6" /><span className="mt-1 block text-[11px] leading-5 text-slate-400">Used only by the server-side question generator. Review generated questions before publishing.</span></label>}<div className="mt-3 flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 truncate text-[11px] text-slate-400">{resource.file_path || resource.url}</span><button type="button" onClick={() => saveResource(resource)} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 disabled:opacity-50"><Save size={14} /> Save changes</button></div></article>; })}</div>}
  </div>;
}

function QuestionEditor({ moduleId, test, setTest, onMessage }) {
  const questions = test?.questions || [];
  const [busy, setBusy] = useState(false);
  const [savingId, setSavingId] = useState(null);

  function patch(id, key, value) { setTest((current) => ({ ...current, has_unpublished_changes: current.is_published ? true : current.has_unpublished_changes, questions: current.questions.map((question) => question.id === id ? { ...question, [key]: value } : question) })); }

  async function addQuestion() {
    setBusy(true); onMessage("");
    try {
      const question = await createTrainingQuestion(moduleId, { question: "New question", question_type: "multiple_choice", options: ["Option 1", "Option 2"], correct_answer: "Option 1", points: 1 });
      setTest((current) => ({ ...current, has_unpublished_changes: current.is_published ? true : current.has_unpublished_changes, questions: [...(current.questions || []), question] }));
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
    try { await deleteTrainingQuestion(question.id); setTest((current) => ({ ...current, has_unpublished_changes: current.is_published ? true : current.has_unpublished_changes, questions: current.questions.filter((item) => item.id !== question.id) })); onMessage("Question removed from the draft; published and in-progress attempts keep their snapshot."); }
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

  return <div className="mt-5 space-y-4">{questions.map((question, index) => <fieldset key={question.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5"><legend className="sr-only">Question {index + 1}</legend><div className="flex flex-col gap-3 sm:flex-row sm:items-center"><p className="flex-1 text-xs font-bold uppercase tracking-wide text-slate-400">Question {index + 1}</p><div className="flex items-center gap-1"><button type="button" onClick={() => move(index, -1)} disabled={busy || index === 0} aria-label={`Move question ${index + 1} up`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-white disabled:opacity-30"><ArrowUp size={16} /></button><button type="button" onClick={() => move(index, 1)} disabled={busy || index === questions.length - 1} aria-label={`Move question ${index + 1} down`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-white disabled:opacity-30"><ArrowDown size={16} /></button><button type="button" onClick={() => removeQuestion(question)} disabled={busy} aria-label={`Delete question ${index + 1}`} className="flex h-10 w-10 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50 disabled:opacity-30"><Trash2 size={16} /></button></div></div><label className="mt-3 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Question text</span><textarea rows={2} maxLength={2000} value={question.question || ""} onChange={(event) => patch(question.id, "question", event.currentTarget.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6" /></label><div className="mt-3 grid gap-3 sm:grid-cols-[1fr_180px]"><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Question type</span><select value={question.question_type} onChange={(event) => { const type = event.currentTarget.value; const defaults = type === "true_false" ? { options: ["True", "False"], correct_answer: "True" } : type === "short_answer" ? { options: null, correct_answer: "" } : { options: ["Option 1", "Option 2"], correct_answer: "Option 1" }; setTest((current) => ({ ...current, has_unpublished_changes: current.is_published ? true : current.has_unpublished_changes, questions: current.questions.map((item) => item.id === question.id ? { ...item, question_type: type, ...defaults } : item) })); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">{QUESTION_TYPES.map((type) => <option key={type} value={type}>{niceType(type)}</option>)}</select></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Points</span><input type="number" min="1" max="100" value={question.points || 1} onChange={(event) => patch(question.id, "points", Number(event.currentTarget.value) || 1)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label></div>{question.question_type === "multiple_choice" && <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-slate-600">Options</p><button type="button" onClick={() => patch(question.id, "options", [...(question.options || []), `Option ${(question.options || []).length + 1}`])} disabled={(question.options || []).length >= 10} className="min-h-9 rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 disabled:opacity-40">Add option</button></div><div className="mt-2 space-y-2">{(question.options || []).map((option, optionIndex) => <div key={`${question.id}-${optionIndex}`} className="flex items-center gap-2"><input value={option} onChange={(event) => { const value = event.currentTarget.value; const next = [...question.options]; next[optionIndex] = value; patch(question.id, "options", next); }} className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" /><button type="button" onClick={() => patch(question.id, "options", question.options.filter((_, i) => i !== optionIndex))} disabled={question.options.length <= 2} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-30" aria-label={`Remove option ${optionIndex + 1}`}><X size={15} /></button></div>)}</div><label className="mt-3 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Correct option</span><select value={question.correct_answer || ""} onChange={(event) => patch(question.id, "correct_answer", event.currentTarget.value)} className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm">{(question.options || []).map((option, i) => <option key={`${i}-${option}`} value={option}>{option || `Option ${i + 1}`}</option>)}</select></label></div>}{question.question_type === "true_false" && <label className="mt-3 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Correct answer</span><select value={question.correct_answer || "True"} onChange={(event) => patch(question.id, "correct_answer", event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option>True</option><option>False</option></select></label>}{question.question_type === "short_answer" && <label className="mt-3 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Expected answer</span><input value={question.correct_answer || ""} onChange={(event) => patch(question.id, "correct_answer", event.currentTarget.value)} maxLength={2000} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>}<div className="mt-3 flex justify-end"><button type="button" onClick={() => saveQuestion(question)} disabled={savingId === question.id || busy} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 disabled:opacity-50">{savingId === question.id ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />} Save question</button></div></fieldset>)}<button type="button" onClick={addQuestion} disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-700 disabled:opacity-50"><Plus size={16} /> Add question</button></div>;
}

export default function TrainingEditor({ identifier }) {
  const [module, setModule] = useState(null);
  const [sections, setSections] = useState([]);
  const [resources, setResources] = useState([]);
  const [test, setTest] = useState(null);
  const [legacyQuiz, setLegacyQuiz] = useState(null);
  const [tab, setTab] = useState(TABS[0]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const [generationBusy, setGenerationBusy] = useState(false);
  const [quizBusy, setQuizBusy] = useState(false);
  const [attemptsBusy, setAttemptsBusy] = useState(false);
  const [attempts, setAttempts] = useState([]);
  const [showAttempts, setShowAttempts] = useState(false);
  const [sourceIds, setSourceIds] = useState([]);
  const [questionCount, setQuestionCount] = useState(5);
  const [legacySourceIds, setLegacySourceIds] = useState([]);
  const [legacyQuestionCount, setLegacyQuestionCount] = useState(5);
  const [newTest, setNewTest] = useState({ title: "", description: "", pass_percentage: 70, max_attempts: null, show_answers_after_submit: true });

  const showMessage = useCallback((message, isError = false) => { setNotice(message); setNoticeError(isError); }, []);

  const load = useCallback(async () => {
    setError("");
    try {
      const item = await getAdminModule(identifier);
      if (!item?.id) throw new Error("The training module could not be found.");
      const [allResources, currentTest, applicationQuiz] = await Promise.all([
        getTrainingResources(item.id),
        getAdminTrainingTest(item.id),
        getAdminQuiz(item.slug),
      ]);
      setModule(item);
      setSections(item.sections || []);
      setResources(allResources);
      setTest(currentTest);
      setLegacyQuiz(applicationQuiz);
      setAttempts([]);
      setShowAttempts(false);
      setNewTest({ title: `${item.title} test`, description: "", pass_percentage: 70, max_attempts: null, show_answers_after_submit: true });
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

  function patchTrainingTest(key, value) {
    setTest((current) => ({ ...current, has_unpublished_changes: current.is_published ? true : current.has_unpublished_changes, [key]: value }));
  }

  async function persistTestDraft() {
    const savedSettings = await updateAdminTrainingTest(module.id, {
      title: test.title,
      description: test.description,
      pass_percentage: Number(test.pass_percentage) || 70,
      max_attempts: test.max_attempts ? Number(test.max_attempts) : null,
      show_answers_after_submit: Boolean(test.show_answers_after_submit),
    });
    const savedQuestions = await Promise.all((test.questions || []).map((question) => updateTrainingQuestion(question.id, {
      question: question.question,
      question_type: question.question_type,
      options: question.question_type === "multiple_choice" ? question.options : undefined,
      correct_answer: question.correct_answer,
      points: Number(question.points) || 1,
      sort_order: Number(question.sort_order) || 0,
    })));
    const saved = { ...savedSettings, questions: savedQuestions };
    setTest(saved);
    return saved;
  }

  async function saveTest(event) {
    event.preventDefault();
    setTestBusy(true); showMessage("");
    try { await persistTestDraft(); showMessage("Test settings and question drafts saved. Publish to update the learner version."); }
    catch (requestError) { showMessage(requestError.message || "Could not save test details and questions.", true); }
    finally { setTestBusy(false); }
  }

  async function createTest(event) {
    event.preventDefault();
    setTestBusy(true); showMessage("");
    try {
      const created = await createAdminTrainingTest(module.id, {
        ...newTest,
        pass_percentage: Number(newTest.pass_percentage) || 70,
        max_attempts: newTest.max_attempts ? Number(newTest.max_attempts) : null,
        show_answers_after_submit: Boolean(newTest.show_answers_after_submit),
      });
      setTest(created);
      showMessage("Test created as a draft. Add questions, review them, then publish.");
    }
    catch (requestError) { showMessage(requestError.message || "Could not create the test.", true); }
    finally { setTestBusy(false); }
  }

  async function removeTest() {
    if (!window.confirm("Delete this test and every question in it? Learners will no longer need to pass a test for this module.")) return;
    setTestBusy(true); showMessage("");
    try { await deleteAdminTrainingTest(module.id); setTest(null); showMessage("Test deleted."); }
    catch (requestError) { showMessage(requestError.message || "Could not delete the test.", true); }
    finally { setTestBusy(false); }
  }

  async function generateTestQuestions() {
    if (!sourceIds.length) { showMessage("Select at least one PDF or video source first.", true); return; }
    setGenerationBusy(true); showMessage("");
    try {
      if (test?.questions?.length) await persistTestDraft();
      const response = await generateTrainingTestQuestions(module.id, sourceIds, Number(questionCount) || 5);
      setTest(response.test);
      showMessage(`${response.generatedCount || 0} source-based draft question${response.generatedCount === 1 ? " was" : "s were"} added. Review and save them before publishing.`);
    } catch (requestError) { showMessage(requestError.message || "Could not generate test questions.", true); }
    finally { setGenerationBusy(false); }
  }

  async function publishTest() {
    setTestBusy(true); showMessage("");
    try {
      await persistTestDraft();
      const published = await publishAdminTrainingTest(module.id);
      setTest(published);
      showMessage("Training test published. Learners now see this frozen question set.");
    }
    catch (requestError) { showMessage(requestError.message || "Could not publish this test.", true); }
    finally { setTestBusy(false); }
  }

  async function unpublishTest() {
    setTestBusy(true); showMessage("");
    try { const unpublished = await unpublishAdminTrainingTest(module.id); setTest(unpublished); showMessage("Training test unpublished. New learners can no longer start it."); }
    catch (requestError) { showMessage(requestError.message || "Could not unpublish this test.", true); }
    finally { setTestBusy(false); }
  }

  async function loadAttempts() {
    setAttemptsBusy(true); showMessage("");
    try { setAttempts(await getAdminTrainingTestAttempts(module.id)); setShowAttempts(true); }
    catch (requestError) { showMessage(requestError.message || "Could not load test attempts.", true); }
    finally { setAttemptsBusy(false); }
  }

  function patchLegacyQuiz(key, value) {
    setLegacyQuiz((current) => ({ ...current, hasUnpublishedChanges: current.isActive ? true : current.hasUnpublishedChanges, [key]: value }));
  }

  function patchLegacyQuestion(index, key, value) {
    setLegacyQuiz((current) => ({
      ...current,
      hasUnpublishedChanges: current.isActive ? true : current.hasUnpublishedChanges,
      questions: current.questions.map((question, questionIndex) => questionIndex === index ? { ...question, [key]: value } : question),
    }));
  }

  function addLegacyQuestion() {
    setLegacyQuiz((current) => ({
      ...current,
      hasUnpublishedChanges: current.isActive ? true : current.hasUnpublishedChanges,
      questions: [...(current.questions || []), {
        id: null,
        questionText: "",
        options: ["", "", "", ""],
        correctOptionIndex: 0,
        explanation: "",
      }],
    }));
  }

  async function removeLegacyQuestion(question, index) {
    if (!window.confirm("Remove this question from the application-test draft? Published and in-progress application snapshots will remain unchanged.")) return;
    setQuizBusy(true); showMessage("");
    try {
      if (question.id) await deleteAdminQuizQuestion(module.slug, question.id);
      setLegacyQuiz((current) => ({
        ...current,
        hasUnpublishedChanges: true,
        questions: current.questions.filter((_, questionIndex) => questionIndex !== index),
      }));
      showMessage("Question removed from the draft. Publish a new version to change the test for future applications.");
    } catch (requestError) { showMessage(requestError.message || "Could not remove this question.", true); }
    finally { setQuizBusy(false); }
  }

  async function persistLegacyQuiz() {
    const saved = await saveAdminQuiz(module.slug, {
      title: legacyQuiz.title,
      passingPercentage: Number(legacyQuiz.passingPercentage) || 70,
      questions: (legacyQuiz.questions || []).map((question, index) => ({
        ...question,
        options: (question.options || []).map((option) => String(option).trim()),
        correctOptionIndex: Number(question.correctOptionIndex ?? 0),
        sortOrder: index + 1,
      })),
    });
    setLegacyQuiz(saved);
    return saved;
  }

  async function saveLegacyQuiz(event) {
    event.preventDefault();
    setQuizBusy(true); showMessage("");
    try { await persistLegacyQuiz(); showMessage("Application-test draft saved. Publish to use this version for new applications."); }
    catch (requestError) { showMessage(requestError.message || "Could not save the application-test draft.", true); }
    finally { setQuizBusy(false); }
  }

  async function generateLegacyQuestions() {
    if (!legacySourceIds.length) { showMessage("Select at least one PDF or video source first.", true); return; }
    setQuizBusy(true); showMessage("");
    try {
      if (legacyQuiz?.questions?.length) await persistLegacyQuiz();
      const generated = await generateAdminQuiz(module.slug, legacySourceIds, Number(legacyQuestionCount) || 5);
      setLegacyQuiz(generated);
      showMessage("Source-based questions were appended to the application-test draft. Review and save before publishing.");
    } catch (requestError) { showMessage(requestError.message || "Could not generate application-test questions.", true); }
    finally { setQuizBusy(false); }
  }

  async function publishLegacyQuiz() {
    setQuizBusy(true); showMessage("");
    try {
      await persistLegacyQuiz();
      const published = await publishAdminQuiz(module.slug);
      setLegacyQuiz(published);
      showMessage("Application test published for future applications.");
    } catch (requestError) { showMessage(requestError.message || "Could not publish the application test.", true); }
    finally { setQuizBusy(false); }
  }

  async function unpublishLegacyQuiz() {
    setQuizBusy(true); showMessage("");
    try { const unpublished = await unpublishAdminQuiz(module.slug); setLegacyQuiz(unpublished); showMessage("Application test unpublished. Applicants must choose to apply without a test until one is published again."); }
    catch (requestError) { showMessage(requestError.message || "Could not unpublish the application test.", true); }
    finally { setQuizBusy(false); }
  }

  if (loading) return <div className="rounded-2xl border border-white/80 bg-white/75 p-8 text-sm text-slate-500">Loading training editor…</div>;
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

    {tab === "Test Section" && <section className="rounded-2xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 backdrop-blur sm:p-7">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Module assessment</p>
      <h3 className="mt-1 text-xl font-black text-slate-950">Training progression test</h3>
      <p className="mt-2 text-sm leading-6 text-slate-500">Learners need to pass the published test and complete required module time and ordered PDF/video resources before the next module unlocks.</p>
      {!test ? <form onSubmit={createTest} className="mt-5 grid gap-4 rounded-2xl border border-dashed border-blue-200 bg-blue-50/40 p-4 sm:grid-cols-2 sm:p-5">
        <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Test title</span><input required maxLength={255} value={newTest.title} onChange={(event) => updateFromEvent(event, setNewTest, "title")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
        <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Description (optional)</span><textarea rows={3} value={newTest.description} onChange={(event) => updateFromEvent(event, setNewTest, "description")} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6" /></label>
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Pass percentage</span><input type="number" required min="1" max="100" value={newTest.pass_percentage} onChange={(event) => updateFromEvent(event, setNewTest, "pass_percentage", (value) => Number(value) || 70)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Attempt limit (optional)</span><input type="number" min="1" max="1000" value={newTest.max_attempts ?? ""} onChange={(event) => updateFromEvent(event, setNewTest, "max_attempts", (value) => value ? Number(value) : null)} placeholder="Unlimited" className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-slate-700 sm:col-span-2"><input type="checkbox" checked={Boolean(newTest.show_answers_after_submit)} onChange={(event) => { const checked = event.currentTarget.checked; setNewTest((current) => ({ ...current, show_answers_after_submit: checked })); }} className="h-5 w-5 accent-blue-700" /> Show correct answers after a learner submits</label>
        <button type="submit" disabled={testBusy} className="mt-auto inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Plus size={16} /> Create draft test</button>
      </form> : <>
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div><span className={`inline-flex rounded-full px-3 py-1.5 text-xs font-bold ${test.is_published ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{test.is_published ? "Published to learners" : "Draft · not visible to learners"}</span>{test.is_published && test.has_unpublished_changes && <p className="mt-2 text-xs font-semibold text-amber-800">There are unpublished edits. Learners still see the last published snapshot.</p>}</div>
          <div className="flex flex-wrap gap-2">{test.is_published ? <>{test.has_unpublished_changes && <button type="button" onClick={publishTest} disabled={testBusy || !test.questions?.length} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">Publish draft updates</button>}<button type="button" onClick={unpublishTest} disabled={testBusy} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800 disabled:opacity-50">Unpublish</button></> : <button type="button" onClick={publishTest} disabled={testBusy || !test.questions?.length} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">Publish current draft</button>}</div>
        </div>
        <form onSubmit={saveTest} className="mt-4 grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 sm:p-5">
          <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Test title</span><input required maxLength={255} value={test.title} onChange={(event) => patchTrainingTest("title", event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
          <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Description</span><textarea rows={3} value={test.description || ""} onChange={(event) => patchTrainingTest("description", event.currentTarget.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6" /></label>
          <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Pass percentage</span><input type="number" required min="1" max="100" value={test.pass_percentage} onChange={(event) => patchTrainingTest("pass_percentage", Number(event.currentTarget.value) || 1)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
          <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Attempt limit (optional)</span><input type="number" min="1" max="1000" value={test.max_attempts ?? ""} onChange={(event) => patchTrainingTest("max_attempts", event.currentTarget.value ? Number(event.currentTarget.value) : null)} placeholder="Unlimited" className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-slate-700 sm:col-span-2"><input type="checkbox" checked={Boolean(test.show_answers_after_submit)} onChange={(event) => patchTrainingTest("show_answers_after_submit", event.currentTarget.checked)} className="h-5 w-5 accent-blue-700" /> Show correct answers after a learner submits</label>
          <div className="flex flex-wrap items-end justify-between gap-2 sm:col-span-2"><button type="submit" disabled={testBusy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Save size={15} /> Save test details</button><button type="button" onClick={removeTest} disabled={testBusy} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 disabled:opacity-50"><Trash2 size={15} /> Delete test</button></div>
        </form>

        <section className="mt-5 rounded-2xl border border-blue-100 bg-blue-50/50 p-4 sm:p-5" aria-labelledby="training-test-generation-title">
          <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700"><Sparkles size={18} /></span><div><h4 id="training-test-generation-title" className="font-extrabold text-slate-900">Generate draft questions from training sources</h4><p className="mt-1 text-xs leading-5 text-slate-600">Select PDFs/videos with readable text or transcripts. Generation appends questions to the draft; review and save each question before publishing. Requires server-side AI configuration.</p></div></div>
          {resources.filter((resource) => ["pdf", "video"].includes(resource.type)).length ? <div className="mt-4 grid gap-2 sm:grid-cols-2">{resources.filter((resource) => ["pdf", "video"].includes(resource.type)).map((resource) => <label key={resource.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-blue-100 bg-white p-3 text-sm"><input type="checkbox" checked={sourceIds.includes(resource.id)} onChange={(event) => { const checked = event.currentTarget.checked; setSourceIds((current) => checked ? [...new Set([...current, resource.id])] : current.filter((id) => id !== resource.id)); }} className="mt-0.5 h-4 w-4 accent-blue-700" /><span><strong className="block text-slate-800">{resource.title}</strong><span className="text-[11px] text-slate-500">{niceType(resource.type)} · {resource.has_transcript ? "transcript available" : resource.type === "pdf" && resource.source === "upload" ? "server PDF extraction may be available" : "add transcript text in Resources"}</span></span></label>)}</div> : <p className="mt-4 rounded-xl bg-white px-4 py-3 text-xs text-slate-600">Add a PDF or video resource before generating questions.</p>}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"><label className="block w-full sm:max-w-48"><span className="mb-1.5 block text-xs font-bold text-slate-600">Question count</span><input type="number" min="1" max="20" value={questionCount} onChange={(event) => setQuestionCount(Number(event.currentTarget.value) || 1)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label><button type="button" onClick={generateTestQuestions} disabled={generationBusy || !sourceIds.length} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{generationBusy ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} />}{generationBusy ? "Generating…" : "Generate draft questions"}</button></div>
        </section>
        <QuestionEditor moduleId={module.id} test={test} setTest={setTest} onMessage={showMessage} />
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" aria-labelledby="attempt-history-title">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h4 id="attempt-history-title" className="flex items-center gap-2 font-extrabold text-slate-900"><History size={17} className="text-blue-700" /> Learner attempt history</h4><p className="mt-1 text-xs leading-5 text-slate-500">Attempt records are stored server-side; in-progress attempts can be resumed by the learner.</p></div><button type="button" onClick={loadAttempts} disabled={attemptsBusy} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 disabled:opacity-50">{attemptsBusy ? <LoaderCircle size={14} className="animate-spin" /> : <History size={14} />}{attemptsBusy ? "Loading…" : showAttempts ? "Refresh attempts" : "Load attempts"}</button></div>
          {showAttempts && (attempts.length ? <div className="mt-4 space-y-3">{attempts.map((attempt) => <details key={attempt.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3"><summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 text-sm"><span><strong className="text-slate-800">{attempt.user?.name || "Deleted user"}</strong><span className="ml-2 text-xs text-slate-500">{attempt.user?.email || ""} · Attempt {attempt.attemptNumber}</span></span><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${attempt.passed ? "bg-emerald-100 text-emerald-800" : attempt.status === "in_progress" ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800"}`}>{attempt.status === "in_progress" ? "In progress" : `${attempt.score ?? 0}% · ${attempt.passed ? "Passed" : "Not passed"}`}</span></summary><div className="mt-3 grid gap-1 text-xs text-slate-500 sm:grid-cols-2"><p>Started: {attempt.startedAt ? new Date(attempt.startedAt).toLocaleString() : "—"}</p><p>Submitted: {attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleString() : "Not submitted"}</p></div>{attempt.questions?.length > 0 && <ul className="mt-3 space-y-2">{attempt.questions.map((answer, index) => <li key={`${attempt.id}-${answer.id || index}`} className="rounded-lg bg-white p-3 text-xs"><p className="font-bold text-slate-800">{answer.question}</p><p className="mt-1 text-slate-600">Learner answer: {answer.answer || "—"} · {answer.isCorrect ? "Correct" : "Incorrect"}</p>{answer.correctAnswer && <p className="mt-1 text-slate-500">Expected answer: {answer.correctAnswer}</p>}</li>)}</ul>}</details>)}</div> : <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-500">No attempts recorded yet.</p>)}
        </section>
      </>}
    </section>}

    {tab === "Application Quiz" && <section className="rounded-2xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 backdrop-blur sm:p-7">
      <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Applicant assessment</p>
      <h3 className="mt-1 text-xl font-black text-slate-950">Legacy application test</h3>
      <p className="mt-2 text-sm leading-6 text-slate-500">This quiz is separate from the module-progression test. Applicants who choose “take the test” receive the published snapshot saved with their application.</p>
      {!legacyQuiz ? <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Loading application quiz…</p> : <>
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center sm:justify-between"><div><span className={`inline-flex rounded-full px-3 py-1.5 text-xs font-bold ${legacyQuiz.isActive ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{legacyQuiz.isActive ? "Published for new applications" : "Unpublished"}</span>{legacyQuiz.isActive && legacyQuiz.hasUnpublishedChanges && <p className="mt-2 text-xs font-semibold text-amber-800">Draft edits are not visible to new applicants until republished.</p>}</div><div className="flex flex-wrap gap-2">{legacyQuiz.isActive ? <>{legacyQuiz.hasUnpublishedChanges && <button type="button" onClick={publishLegacyQuiz} disabled={quizBusy || !legacyQuiz.questions?.length} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">Publish draft updates</button>}<button type="button" onClick={unpublishLegacyQuiz} disabled={quizBusy} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-800 disabled:opacity-50">Unpublish</button></> : <button type="button" onClick={publishLegacyQuiz} disabled={quizBusy || !legacyQuiz.questions?.length} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">Publish for new applications</button>}</div></div>
        <section className="mt-5 rounded-2xl border border-blue-100 bg-blue-50/50 p-4 sm:p-5" aria-labelledby="application-quiz-generation-title">
          <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700"><Sparkles size={18} /></span><div><h4 id="application-quiz-generation-title" className="font-extrabold text-slate-900">Generate from selected resources</h4><p className="mt-1 text-xs leading-5 text-slate-600">Questions are appended to the draft and are not live until you save and publish them.</p></div></div>
          {resources.filter((resource) => ["pdf", "video"].includes(resource.type)).length ? <div className="mt-4 grid gap-2 sm:grid-cols-2">{resources.filter((resource) => ["pdf", "video"].includes(resource.type)).map((resource) => <label key={resource.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-blue-100 bg-white p-3 text-sm"><input type="checkbox" checked={legacySourceIds.includes(resource.id)} onChange={(event) => { const checked = event.currentTarget.checked; setLegacySourceIds((current) => checked ? [...new Set([...current, resource.id])] : current.filter((id) => id !== resource.id)); }} className="mt-0.5 h-4 w-4 accent-blue-700" /><span><strong className="block text-slate-800">{resource.title}</strong><span className="text-[11px] text-slate-500">{niceType(resource.type)} · {resource.has_transcript ? "transcript available" : resource.type === "pdf" && resource.source === "upload" ? "server PDF extraction may be available" : "add transcript text in Resources"}</span></span></label>)}</div> : <p className="mt-4 rounded-xl bg-white px-4 py-3 text-xs text-slate-600">Add a PDF or video resource before generating questions.</p>}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"><label className="block w-full sm:max-w-48"><span className="mb-1.5 block text-xs font-bold text-slate-600">Question count</span><input type="number" min="1" max="20" value={legacyQuestionCount} onChange={(event) => setLegacyQuestionCount(Number(event.currentTarget.value) || 1)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label><button type="button" onClick={generateLegacyQuestions} disabled={quizBusy || !legacySourceIds.length} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{quizBusy ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} />}{quizBusy ? "Generating…" : "Generate application questions"}</button></div>
        </section>
        <form onSubmit={saveLegacyQuiz} className="mt-5 space-y-4">
          <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2"><label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Quiz title</span><input required maxLength={255} value={legacyQuiz.title || ""} onChange={(event) => patchLegacyQuiz("title", event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Pass percentage</span><input type="number" required min="1" max="100" value={legacyQuiz.passingPercentage || 70} onChange={(event) => patchLegacyQuiz("passingPercentage", Number(event.currentTarget.value) || 1)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label></div>
          {(legacyQuiz.questions || []).map((question, index) => <fieldset key={question.id || `new-${index}`} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"><legend className="sr-only">Application question {index + 1}</legend><div className="flex items-center justify-between gap-3"><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Question {index + 1}</p><button type="button" onClick={() => removeLegacyQuestion(question, index)} disabled={quizBusy} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"><Trash2 size={14} /> Remove from draft</button></div><label className="mt-2 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Question text</span><textarea required rows={2} maxLength={2000} value={question.questionText || ""} onChange={(event) => patchLegacyQuestion(index, "questionText", event.currentTarget.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm leading-6" /></label><div className="mt-3 grid gap-3 sm:grid-cols-2">{(question.options || []).map((option, optionIndex) => <label key={`app-q-${index}-option-${optionIndex}`} className="block"><span className="mb-1 block text-[11px] font-bold text-slate-500">Option {optionIndex + 1}</span><input required maxLength={300} value={option} onChange={(event) => patchLegacyQuestion(index, "options", question.options.map((item, i) => i === optionIndex ? event.currentTarget.value : item))} className="min-h-10 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></label>)}</div><label className="mt-3 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Correct option</span><select value={question.correctOptionIndex ?? 0} onChange={(event) => patchLegacyQuestion(index, "correctOptionIndex", Number(event.currentTarget.value))} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">{(question.options || []).map((option, optionIndex) => <option key={`${index}-${optionIndex}`} value={optionIndex}>{option || `Option ${optionIndex + 1}`}</option>)}</select></label><label className="mt-3 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Explanation (optional)</span><textarea rows={2} maxLength={2000} value={question.explanation || ""} onChange={(event) => patchLegacyQuestion(index, "explanation", event.currentTarget.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm leading-6" /></label></fieldset>)}
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-between"><button type="button" onClick={addLegacyQuestion} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-700"><Plus size={16} /> Add question</button><button type="submit" disabled={quizBusy || !legacyQuiz.questions?.length} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{quizBusy ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />} Save application-test draft</button></div>
        </form>
      </>}
    </section>}
  </div>;
}
