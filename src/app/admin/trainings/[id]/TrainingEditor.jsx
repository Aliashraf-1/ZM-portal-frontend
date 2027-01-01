"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, Clock3, FileText, Image as ImageIcon, LoaderCircle, Play, Plus, Save, Sparkles, Trash2, Upload, X } from "lucide-react";
import {
  createSubmissionReference, createAdminTrainingTest, createTrainingQuestion, createTrainingResource, createTrainingSection,
  deleteAdminTrainingTestById, deleteTrainingQuestion, deleteTrainingResource, deleteTrainingSection,
  generateAdminTrainingTest, prepareAssessmentVideoSources, getAdminModule, getAdminTrainingTest, getTrainingResources, getUploadReceipt, importPdfQuestions,
  reorderTrainingQuestions,
  reorderTrainingResources, reorderTrainingSections, updateAdminTrainingTestById, updateTrainingModule,
  updateTrainingQuestion, updateTrainingResource, updateTrainingSection, uploadTrainingResource,
} from "@/lib/content";
import { courseIconOptions, CourseIcon } from "@/lib/icons";
import { getCurrentUser } from "@/lib/auth";
import { getApiToken, apiRequest } from "@/lib/api";
import AiAssessmentPanel from "@/components/AiAssessmentPanel";
import AiAssessmentReviews from "@/components/AiAssessmentReviews";
import AssessmentResults from "@/components/AssessmentResults";

const TABS = ["Basic Info", "Hero Section", "Sections", "Resources", "Test Section", "AI Assessment Engine"];
const SECTION_TYPES = ["hero", "heading", "paragraph", "callout", "list"];
const QUESTION_TYPES = ["multiple_choice", "multiple_select", "true_false", "fill_blank", "short_answer", "long_answer", "scenario", "case_study", "practical", "analytical"];
const choiceTypes = ["multiple_choice", "multiple_select"];
const descriptiveTypes = ["long_answer", "scenario", "case_study", "practical", "analytical"]; 
function selections(value) { try { const list = JSON.parse(value); return Array.isArray(list) ? list : []; } catch { return []; } }

function updateFromEvent(event, setter, key, transform = (value) => value) {
  const value = transform(event.currentTarget.value);
  setter((current) => ({ ...current, [key]: value }));
}

function niceType(value) { return String(value || "").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()); }
function fileSize(bytes) { if (!bytes) return "0 B"; const units = ["B", "KB", "MB", "GB"]; const rank = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024))); return `${(bytes / (1024 ** rank)).toFixed(rank ? 1 : 0)} ${units[rank]}`; }
function isUnsavedQuestion(question) { return String(question.id).startsWith("import-"); }

function StatusMessage({ message, error = false }) {
  if (!message) return null;
  return <p className={`rounded-xl border px-4 py-3 text-sm ${error ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`} role={error ? "alert" : "status"}>{!error && <CheckCircle2 size={15} className="mr-1.5 inline" />}{message}</p>;
}

function GenerationSources({ resources, value, onChange, disabled, onMessage }) {
  const sources = resources.filter((resource) => ["pdf", "video"].includes(resource.type));

  function toggle(resourceId, checked) {
    onChange((current) => ({
      ...current,
      sourceIds: checked ? [...current.sourceIds, resourceId] : current.sourceIds.filter((id) => id !== resourceId),
    }));
  }

  function setTranscript(resourceId, text) {
    onChange((current) => ({ ...current, transcripts: { ...current.transcripts, [resourceId]: text } }));
  }

  async function readTranscript(event, resourceId) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if (!/\.(txt|vtt|srt)$/i.test(file.name) || file.size > 240000) {
      onMessage("Choose a UTF-8 .txt, .vtt, or .srt transcript up to 240 KB.", true);
      return;
    }
    try {
      const text = await file.text();
      if (text.includes("\uFFFD") || text.length > 60000) {
        onMessage("Use a UTF-8 transcript with no more than 60,000 characters.", true);
        return;
      }
      setTranscript(resourceId, text);
      onMessage("Transcript loaded for this generation. Review the selected sources before generating.");
    } catch {
      onMessage("The transcript could not be read. Try another text or caption file.", true);
    }
  }

  return <fieldset disabled={disabled} className="space-y-4 rounded-xl border border-violet-200 bg-violet-50/60 p-4 sm:col-span-2">
    <legend className="px-1 text-sm font-extrabold text-violet-900">AI source material</legend>
    <p className="text-xs leading-5 text-slate-600">Select up to 10 PDFs or videos. Uploaded PDFs are read automatically. Uploaded videos are automatically analyzed after approval when you generate. You may optionally provide a verified transcript; external video links require real lesson content. The generated test is saved as a draft for your review.</p>
    {sources.length === 0 ? <p className="text-sm text-slate-500">Add a PDF or video in Resources before generating a test.</p> : <div className="space-y-3">
      {sources.map((resource) => {
        const selected = value.sourceIds.includes(resource.id);
        const needsPdfUpload = resource.type === "pdf" && !resource.file_path;
        return <div key={resource.id} className="rounded-lg border border-violet-100 bg-white p-3">
          <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700">
            <input type="checkbox" checked={selected} disabled={needsPdfUpload || (!selected && value.sourceIds.length >= 10)} onChange={(event) => toggle(resource.id, event.currentTarget.checked)} className="mt-0.5 h-4 w-4 accent-violet-700" />
            <span><strong>{resource.title}</strong><span className="ml-1 text-xs text-slate-500">({niceType(resource.type)})</span>{needsPdfUpload && <span className="mt-1 block text-xs text-amber-800">Upload this PDF in Resources to use its content for generation.</span>}</span>
          </label>
          {selected && resource.type === "video" && <div className="mt-3 space-y-2">
            <label className="block"><span className="mb-1 block text-xs font-bold text-slate-600">Transcript for {resource.title}</span><textarea aria-label={`Transcript for ${resource.title}`} rows={5} maxLength={60000} value={value.transcripts[resource.id] || ""} onChange={(event) => setTranscript(resource.id, event.currentTarget.value)} placeholder={resource.file_path?"Optional — leave blank to use saved or automatic video analysis":"Paste the actual spoken content or captions for this video..."} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm leading-6" /></label>
            <label className="block"><span className="mb-1 block text-xs text-slate-500">Or upload its transcript / captions (.txt, .vtt, .srt)</span><input type="file" accept=".txt,.vtt,.srt,text/plain,text/vtt" onChange={(event) => readTranscript(event, resource.id)} className="block w-full text-xs text-slate-500 file:mr-2 file:rounded-lg file:border-0 file:bg-violet-50 file:px-3 file:py-2 file:text-violet-700" /></label>
          </div>}
        </div>;
      })}
    </div>}
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block"><span className="mb-1 block text-xs font-bold text-slate-600">Number of AI questions</span><input type="number" min="1" max="20" value={value.count} onChange={(event) => updateFromEvent(event, onChange, "count")} className="min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" /></label>
      <label className="block"><span className="mb-1 block text-xs font-bold text-slate-600">AI question type</span><select value={value.questionType} onChange={(event) => updateFromEvent(event, onChange, "questionType")} className="min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"><option value="multiple_choice">Multiple choice</option><option value="true_false">True / false</option></select></label>
    </div>
  </fieldset>;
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
    <form onSubmit={addSection} className="rounded-2xl border border-dashed border-blue-200 bg-blue-50/40 p-4 sm:p-5"><div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700"><Plus size={19} /></span><div><h3 className="font-extrabold text-slate-900">Add a content section</h3><p className="mt-1 text-xs leading-5 text-slate-500">Sections appear in the order shown. Use a heading, paragraph, blue/amber callout, or line-by-line list.</p></div></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Section title</span><input required maxLength={255} value={draft.title} onChange={(event) => updateFromEvent(event, setDraft, "title")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Content type</span><select value={draft.section_type} onChange={(event) => updateFromEvent(event, setDraft, "section_type")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">{SECTION_TYPES.map((type) => <option key={type} value={type}>{niceType(type)}</option>)}</select></label>{draft.section_type === "callout" && <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Callout tone</span><select value={draft.callout_tone} onChange={(event) => updateFromEvent(event, setDraft, "callout_tone")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="blue">Blue</option><option value="amber">Amber</option></select></label>}<label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Content</span><textarea aria-label="Content" rows={4} maxLength={20000} value={draft.content} onChange={(event) => updateFromEvent(event, setDraft, "content")} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6" /></label></div><button type="submit" disabled={busy} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Plus size={16} /> Add section</button></form>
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
  const [uploadStatus, setUploadStatus] = useState({ phase: "uploading" });
  const [transfer, setTransfer] = useState(null);
  const uploadController = useRef(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState({});

  const sectionLabel = (id) => sections.find((section) => String(section.id) === String(id))?.title || "Main module";

  const addInFlight = useRef(false);
  const fileInputRef = useRef(null);
  const pendingKey = 'zd_pending_upload:' + (getCurrentUser()?.id ?? 'none') + ':' + moduleId;
  const [pending, setPending] = useState(null);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(pendingKey);
      setPending(stored && /^[0-9a-f-]{36}$/i.test(stored) ? stored : null);
    } catch { setPending(null); }
  }, [pendingKey]);

  // Read only local video metadata; never upload or change saved learning data.
  useEffect(() => {
    if (type !== "video" || source !== "upload" || !file || typeof URL.createObjectURL !== "function") return undefined;
    let objectUrl;
    try { objectUrl = URL.createObjectURL(file); } catch { return undefined; }
    const video = document.createElement("video");
    video.preload = "metadata";
    let active = true;
    video.onloadedmetadata = () => {
      if (!active || !Number.isFinite(video.duration) || video.duration <= 0) return;
      const minutes = Math.max(1, Math.ceil(video.duration / 60));
      if (minutes <= 120) setDuration(current => current || String(minutes));
    };
    video.src = objectUrl;
    return () => {
      active = false; video.onloadedmetadata = null;
      video.removeAttribute("src"); URL.revokeObjectURL(objectUrl);
    };
  }, [file, type, source]);

  const uploadLabel = uploadStatus.phase === "checking" ? "Checking saved upload…"
    : uploadStatus.phase === "checkingChunk" ? `Verifying chunk ${uploadStatus.chunk} of ${uploadStatus.total}…`
    : uploadStatus.phase === "retrying" ? `Retrying chunk ${uploadStatus.chunk} of ${uploadStatus.total} (attempt ${uploadStatus.attempt}/3)…`
    : uploadStatus.phase === "finalizing" ? "Verifying and saving file on server…"
    : uploadStatus.phase === "complete" ? "Upload confirmed"
    : uploadStatus.concurrency > 1 ? `Uploading video · ${uploadStatus.confirmed || 0} of ${uploadStatus.total} chunks confirmed`
    : uploadStatus.total ? `Uploading chunk ${uploadStatus.chunk} of ${uploadStatus.total}…` : "Uploading…";
  const canCancelTransfer = busy && source === "upload" && ["uploading", "checkingChunk", "retrying"].includes(uploadStatus.phase) && Boolean(uploadController.current);

  function rememberReference(reference) {
    setPending(reference);
    try {
      if (reference) sessionStorage.setItem(pendingKey, reference);
      else sessionStorage.removeItem(pendingKey);
    } catch { /* The current editor still retains the reference in memory. */ }
  }

  async function showSavedResource(saved, message, token) {
    if (getApiToken() !== token) return;
    setResources((items) => [...items.filter((item) => String(item.id) !== String(saved.id)), saved]);
    rememberReference(null);
    setTitle(""); setUrl(""); setFile(null); setDuration(""); setRequiredMinutes(""); setSectionId("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    setProgress(100);
    onMessage(message);
    try {
      const refreshed = await getTrainingResources(moduleId);
      if (getApiToken() !== token) return;
      if (!Array.isArray(refreshed) || !refreshed.some((item) => String(item.id) === String(saved.id))) {
        throw new Error("The new resource is not yet visible in the refreshed list.");
      }
      setResources(refreshed);
    } catch {
      if (getApiToken() === token) onMessage(message + " The resource list could not be refreshed; reload this page, not the file.");
    }
  }

  async function checkSavedUpload() {
    if (addInFlight.current || !pending) return;
    addInFlight.current = true; setBusy(true); setUploadStatus({ phase: "checking" }); onMessage("");
    const token = getApiToken();
    try {
      const saved = await getUploadReceipt(moduleId, pending, token);
      if (saved) await showSavedResource(saved, "Upload recovered. The saved resource has been added to the list.", token);
      else onMessage("No completed upload receipt is visible yet. Do not start a new upload. You can check again or deliberately resume using the same reference and the original file and settings.", true);
    } catch (error) {
      if (getApiToken() === token) onMessage(error.message || "The saved upload could not be checked.", true);
    } finally { addInFlight.current = false; setBusy(false); }
  }

  async function addResource(event) {
    event.preventDefault();
    if (addInFlight.current) return;
    if (pending && (source !== "upload" || !file)) {
      onMessage("Check the pending upload or select its original file before continuing.", true);
      return;
    }
    if (pending && !window.confirm("Retry the same upload reference using the original file, module, section and settings? For videos, the entire file will be sent again if it has not already been saved.")) return;
    addInFlight.current = true;
    setBusy(true); setProgress(0); setTransfer(null); setUploadStatus({ phase: "uploading" }); onMessage("");
    const token = getApiToken();
    const controller = source === "upload" ? new AbortController() : null;
    uploadController.current = controller;
    try {
      const payload = { type, title: (title.trim() || file?.name.replace(/\.[^.]+$/, "") || "Training resource").slice(0, 255), section_id: sectionId ? Number(sectionId) : null, required_minutes: Number(requiredMinutes) || 0, ...(type === "video" ? { duration_minutes: Number(duration) } : {}) };
      const saved = source === "url"
        ? await createTrainingResource(moduleId, { ...payload, url: url.trim() })
        : await uploadTrainingResource({ moduleId, file, ...payload, durationMinutes: payload.duration_minutes, sectionId: payload.section_id, requiredMinutes: payload.required_minutes, uploadId: pending, onReference: rememberReference, onProgress: setProgress, onStatus: setUploadStatus, onTransfer: setTransfer, signal: controller?.signal });
      if (!saved?.id) throw new Error("The resource could not be confirmed. Check the list before creating it again.");
      await showSavedResource(saved, source === "upload" ? "Upload complete. Resource added to the sequence." : "Resource added to the sequence.", token);
    } catch (error) {
      if (getApiToken() === token) {
        if (source === "upload" && error.uploadOutcome === "rejected" && !pending) rememberReference(null);
        const reference = error.requestId ? " Reference: " + error.requestId + "." : "";
        onMessage((error.message || "Could not add this resource.") + reference, true);
      }
    } finally { uploadController.current = null; addInFlight.current = false; setBusy(false); }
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
    <form onSubmit={addResource} className="min-w-0 rounded-2xl border border-blue-100 bg-white/90 p-4 shadow-sm sm:p-5">{pending && <div className="mb-4 min-w-0 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"><p className="font-bold">Pending upload reference</p><p className="mt-1 break-all text-xs">{pending}</p><p className="mt-2">Check whether this upload was saved before starting another. If necessary, resume using the original file and settings.</p><button type="button" onClick={checkSavedUpload} disabled={busy} className="mt-3 min-h-11 rounded-lg border border-amber-300 px-3 py-2 text-sm font-bold disabled:opacity-50">Check saved upload</button></div>}<fieldset disabled={busy} className="min-w-0 grid gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Resource type</span><select aria-label="Resource type" value={type} onChange={(event) => { const nextType = event.currentTarget.value; setType(nextType); setFile(null); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="video">Video</option><option value="pdf">PDF</option><option value="image">Image</option></select></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Source</span><select aria-label="Source" value={source} onChange={(event) => { setSource(event.currentTarget.value); setFile(null); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="url">External URL</option><option value="upload">Upload a file</option></select></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Display title</span><input value={title} onChange={(event) => setTitle(event.currentTarget.value)} maxLength={255} placeholder={file?.name || "e.g. Site visit overview"} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Add to section</span><select value={sectionId} onChange={(event) => setSectionId(event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Main module resources</option>{sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select></label>{type === "video" && <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Duration (minutes)</span><input type="number" required min="1" max="120" value={duration} onChange={(event) => setDuration(event.currentTarget.value)} placeholder="e.g. 12" className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /><span className="mt-1 block text-[11px] text-slate-400">Detected automatically when possible. Enter whole minutes (1–120); round shorter videos up.</span></label>}
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Required learning time (minutes)</span><input type="number" min="0" max="600" value={requiredMinutes} onChange={(event) => setRequiredMinutes(event.currentTarget.value)} placeholder="0 = no requirement" className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /><span className="mt-1 block text-[11px] text-slate-400">Learners must spend this much time on the resource before the next one unlocks. 0 means no requirement.</span></label>{source === "url" ? <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Resource URL</span><input type="url" required value={url} onChange={(event) => setUrl(event.currentTarget.value)} placeholder="https://..." className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label> : <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Choose {type === "video" ? "MP4, WebM, or Ogg video" : type === "pdf" ? "PDF document" : "image"}</span><input key={`${type}:${source}`} ref={fileInputRef} type="file" required accept={type === "video" ? ".mp4,.webm,.ogg,.ogv,video/mp4,video/webm,video/ogg" : type === "pdf" ? ".pdf,application/pdf" : ".jpg,.jpeg,.png,.webp,.gif,.avif,image/*"} onChange={(event) => { const selectedFile = event.currentTarget.files?.[0] || null; setFile(selectedFile); if (selectedFile && !title) setTitle(selectedFile.name.replace(/\.[^.]+$/, "").slice(0, 255)); }} className="block min-h-11 w-full text-xs text-slate-500 file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-bold file:text-blue-700" /><p className="mt-1 text-[11px] leading-5 text-slate-400">Videos up to 1 GiB (1024 MiB) use one direct upload, subject to server limits. Interrupted video transfers must restart with the original file; check the saved reference first.</p>{file && <div className="mt-2 break-all rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600"><strong>Current file:</strong> {file.name} · {fileSize(file.size)}</div>}</label>}</fieldset>{busy && source === "upload" && <div className="mt-4" role="status"><div className="flex justify-between text-xs font-semibold text-slate-600"><span className="min-w-0 break-words">{uploadLabel}</span><span className="shrink-0">{progress}%</span></div><div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-blue-700 to-cyan-500 transition-all" style={{ width: `${progress}%` }} /></div>{transfer && <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600"><span>{fileSize(transfer.loadedBytes)} / {fileSize(transfer.totalBytes)}</span>{uploadStatus.phase === "uploading" && transfer.bytesPerSecond > 0 && <><span>{fileSize(transfer.bytesPerSecond)}/s</span><span>About {Math.ceil(transfer.remainingSeconds)}s left to send</span></>}</div>}{canCancelTransfer && <button type="button" onClick={() => uploadController.current?.abort()} className="mt-3 min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Cancel transfer</button>}</div>}<button type="submit" disabled={busy || (source === "upload" && !file) || (Boolean(pending) && source !== "upload")} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin" /> : source === "upload" ? <Upload size={16} /> : <Plus size={16} />}{busy ? "Please wait..." : pending ? "Resume same upload" : "Add resource"}</button></form>
    {resources.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-5 py-10 text-center text-sm text-slate-500">No resources yet. Add a URL or upload a file above.</div> : <div className="space-y-3">{resources.map((resource) => { const values = { ...resource, ...(editing[resource.id] || {}) }; const group = resources.filter((item) => (item.section_id || null) === (resource.section_id || null)); const index = group.findIndex((item) => item.id === resource.id); const Icon = resource.type === "video" ? Play : resource.type === "pdf" ? FileText : ImageIcon; return <article key={resource.id} className="min-w-0 rounded-2xl border border-slate-200 bg-white/85 p-4 shadow-sm"><div className="flex flex-wrap items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Icon size={18} /></span><div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{niceType(resource.type)} · {resource.source === "upload" ? "Uploaded file" : "External URL"} · {sectionLabel(resource.section_id)}</p><label className="mt-1 block"><span className="sr-only">Resource title</span><input value={values.title || ""} onChange={(event) => patchResource(resource.id, "title", event.currentTarget.value)} maxLength={255} className="min-h-10 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-800" /></label></div><div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-0.5 sm:w-auto"><button type="button" onClick={() => moveResource(resource, -1)} disabled={busy || index === 0} aria-label={`Move ${resource.title} up`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-30"><ArrowUp size={16} /></button><button type="button" onClick={() => moveResource(resource, 1)} disabled={busy || index === group.length - 1} aria-label={`Move ${resource.title} down`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-30"><ArrowDown size={16} /></button><button type="button" onClick={() => removeResource(resource)} disabled={busy} aria-label={`Delete ${resource.title}`} className="flex h-10 w-10 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50 disabled:opacity-30"><Trash2 size={16} /></button></div></div><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="block"><span className="mb-1 block text-[11px] font-bold text-slate-500">Section</span><select value={values.section_id || ""} onChange={(event) => patchResource(resource.id, "section_id", event.currentTarget.value ? Number(event.currentTarget.value) : null)} className="min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"><option value="">Main module resources</option>{sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}</select></label>{resource.type === "video" && <label className="block"><span className="mb-1 block text-[11px] font-bold text-slate-500">Duration (minutes)</span><input type="number" min="1" max="120" value={values.duration_minutes || ""} onChange={(event) => patchResource(resource.id, "duration_minutes", event.currentTarget.value ? Number(event.currentTarget.value) : null)} className="min-h-10 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></label>}<label className="block"><span className="mb-1 block text-[11px] font-bold text-slate-500">Required time (min)</span><input type="number" min="0" max="600" value={values.required_minutes ?? ""} onChange={(event) => patchResource(resource.id, "required_minutes", event.currentTarget.value === "" ? "" : Number(event.currentTarget.value))} className="min-h-10 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" placeholder="0" /></label>{resource.source === "url" && <label className="block sm:col-span-2"><span className="mb-1 block text-[11px] font-bold text-slate-500">URL</span><input type="url" value={values.url || ""} onChange={(event) => patchResource(resource.id, "url", event.currentTarget.value)} className="min-h-10 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></label>}</div><div className="mt-3 flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 truncate text-[11px] text-slate-400">{resource.file_path || resource.url}</span><button type="button" onClick={() => saveResource(resource)} disabled={busy} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 disabled:opacity-50"><Save size={14} /> Save changes</button></div></article>; })}</div>}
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
    onMessage(`${newQuestions.length} unsaved question(s) added to “${target.title}”. Review the answers and click Save question on each item to keep it.`);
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

function TranslationEditor({testId}) {
  const [language,setLanguage]=useState("ur");
  const [consent,setConsent]=useState(false);
  const [translation,setTranslation]=useState(null);
  const [source,setSource]=useState(null);
  const [draft,setDraft]=useState(null);
  const [reviewed,setReviewed]=useState(false);
  const [dirty,setDirty]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const epoch=useRef(0);
  useEffect(()=>()=>{epoch.current++;},[]);
  const base="admin/training-tests/"+testId+"/translations/"+language;
  const buttonClass="min-h-11 rounded-xl border border-blue-200 px-3 py-2 text-sm font-bold text-blue-800 disabled:opacity-50 dark:border-slate-600 dark:text-blue-300";
  const inputClass="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900";
  function record(response){
    if(!response?.translation||!response?.source)throw new Error("Translation data was incomplete.");
    setTranslation(response.translation);setSource(response.source);setDraft(response.translation.payload);setDirty(false);setReviewed(false);
  }
  async function action(mode){
    if(busy)return;
    const token=getApiToken(),run=++epoch.current,valid=()=>epoch.current===run&&getApiToken()===token;
    setBusy(true);setMessage("");
    try{
      let response;
      if(mode==="generate"){
        do{
          response=await apiRequest(base+"/step",{method:"POST",auth:token,body:{consent:true},timeoutMs:110000});
          if(!valid())return;
          record(response);
          if(response.translation.status!=="ready")break;
          await new Promise(resolve=>setTimeout(resolve,500));
        }while(valid());
      }else if(mode==="save"){
        response=await apiRequest(base,{method:"PUT",auth:token,body:{fingerprint:translation.fingerprint,revision:translation.revision,payload:draft}});
        if(valid())record(response);
      }else if(mode==="approve"){
        response=await apiRequest(base+"/approve",{method:"POST",auth:token,body:{fingerprint:translation.fingerprint,revision:translation.revision,reviewed:true}});
        if(valid())record(response);
      }else{
        response=await apiRequest(base,{auth:token});
        if(valid())record(response);
      }
      if(valid())setMessage(response?.translation?.status==="approved"?"Approved translation is available to learners when the original assessment is published.":response?.translation?.status==="complete"?"Review every translation and answer equivalent before approval.":response?.translation?.status==="running"?"A batch is running. Check saved translation before continuing.":"Saved translation loaded.");
    }catch(error){if(valid())setMessage(error.message||"Translation request interrupted. Reload saved progress before retrying.");}
    finally{if(valid())setBusy(false);}
  }
  function edit(key,value){setDraft(old=>({...old,[key]:value}));setDirty(true);setReviewed(false);}
  function editQuestion(id,key,value){setDraft(old=>({...old,questions:old.questions.map(q=>q.id===id?{...q,[key]:value}:q)}));setDirty(true);setReviewed(false);}
  const editable=translation?.status==="complete"&&!busy;
  return <details className="mt-4 min-w-0 rounded-2xl border border-blue-200 p-4 dark:border-slate-700">
    <summary className="cursor-pointer text-sm font-bold">English / Urdu assessment translations</summary>
    <p className="mt-2 text-xs text-slate-500">Save the original questions first. Generate both languages separately, review meaning and option order, and approve each translation. Learners use the same test, answers, time limit and points.</p>
    <div className="mt-3 flex flex-wrap gap-2"><label className="text-sm">Target language <select className="ml-2 min-h-11 rounded-lg border px-2 dark:bg-slate-900" disabled={busy||dirty} value={language} onChange={e=>{setLanguage(e.target.value);setTranslation(null);setSource(null);setDraft(null);setMessage("");setReviewed(false);}}><option value="ur">Urdu / اردو</option><option value="en">English</option></select></label><button type="button" className={buttonClass} disabled={busy||dirty} onClick={()=>action("load")}>Load saved translation</button></div>
    <label className="mt-3 flex items-start gap-2 text-xs"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/> I approve sending the saved assessment and answer material to the configured AI provider for translation.</label>
    <div className="mt-3 flex flex-wrap gap-2"><button type="button" className={buttonClass} disabled={busy||!consent||dirty||["complete","approved"].includes(translation?.status)} onClick={()=>action("generate")}>{busy?"Working…":"Generate / resume translation"}</button>{busy&&<button type="button" className={buttonClass} onClick={()=>{epoch.current++;setBusy(false);setMessage("Paused after the current server request. Reload saved progress before continuing.");}}>Pause</button>}</div>
    {translation&&<p className="mt-3 text-xs font-semibold">{translation.translated}/{translation.total} questions · {translation.status} · {translation.calls} calls reserved</p>}
    {message&&<p role="status" className="mt-2 break-words text-sm">{message}</p>}
    {draft?.title&&<div className="mt-4 space-y-3">
      <label className="block text-xs font-bold">Translated title<input dir={language==="ur"?"rtl":"ltr"} className={inputClass} disabled={!editable} value={draft.title} onChange={e=>edit("title",e.target.value)}/></label>
      <label className="block text-xs font-bold">Translated instructions<textarea dir={language==="ur"?"rtl":"ltr"} className={inputClass} disabled={!editable} rows={2} value={draft.description||""} onChange={e=>edit("description",e.target.value)}/></label>
      <div className="max-h-[32rem] space-y-3 overflow-y-auto">{draft.questions.map((q,index)=>{
        const original=source?.questions?.find(item=>item.id===q.id);
        return <div key={q.id} className="min-w-0 rounded-xl border border-slate-200 p-3 dark:border-slate-700"><p className="text-xs font-bold">Question {index+1} · Original ID {q.id}</p><p className="mt-1 break-words text-xs">{original?.question}</p><textarea aria-label={"Translated question "+(index+1)} dir={language==="ur"?"rtl":"ltr"} className={inputClass+" mt-2"} rows={2} value={q.question} disabled={!editable} onChange={e=>editQuestion(q.id,"question",e.target.value)}/>
          {q.options.map((option,i)=><label className="mt-2 block text-xs" key={i}>Option {i+1} · {original?.options[i]}{original?.accepted_answers?.includes(original?.options[i])?" (original correct option)":""}<input dir={language==="ur"?"rtl":"ltr"} className={inputClass} disabled={!editable} value={option} onChange={e=>editQuestion(q.id,"options",q.options.map((v,j)=>j===i?e.target.value:v))}/></label>)}
          <p className="mt-2 break-words text-xs">Original accepted answer(s): {original?.accepted_answers?.join(" · ")}</p>
          <label className="mt-2 block text-xs">Translated accepted/model answers (one per line)<textarea dir={language==="ur"?"rtl":"ltr"} className={inputClass} disabled={!editable} rows={3} value={q.accepted_answers.join("\n")} onChange={e=>editQuestion(q.id,"accepted_answers",e.target.value.split("\n"))}/></label>
          <label className="mt-2 block text-xs">Explanation<textarea dir={language==="ur"?"rtl":"ltr"} className={inputClass} disabled={!editable} rows={2} value={q.explanation} onChange={e=>editQuestion(q.id,"explanation",e.target.value)}/></label>
          <label className="mt-2 block text-xs">Marking rubric<textarea dir={language==="ur"?"rtl":"ltr"} className={inputClass} disabled={!editable} rows={2} value={q.rubric} onChange={e=>editQuestion(q.id,"rubric",e.target.value)}/></label>
        </div>;
      })}</div>
      {translation.status==="complete"&&<div className="space-y-2"><div className="flex flex-wrap gap-2"><button type="button" className={buttonClass} disabled={busy||!dirty} onClick={()=>action("save")}>Save translation edits</button>{dirty&&<button type="button" className={buttonClass} disabled={busy} onClick={()=>{setDraft(translation.payload);setDirty(false);setReviewed(false);}}>Discard unsaved edits</button>}</div><label className="flex items-start gap-2 text-xs"><input type="checkbox" disabled={dirty||busy} checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> I reviewed the language, original answer positions, equivalent answers and rubrics. Approved translations cannot be edited in place.</label><button type="button" className={buttonClass} disabled={busy||dirty||!reviewed} onClick={()=>action("approve")}>Approve translation</button></div>}
    </div>}
  </details>;
}

function QuestionEditor({ moduleId, test, setTest, onMessage }) {
  const questions = test?.questions || [];
  const [busy, setBusy] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const revisionIds = useRef(new Map());

  function patch(id, key, value) { setTest((current) => ({ ...current, questions: current.questions.map((question) => question.id === id ? { ...question, [key]: value } : question) })); }

  function patchDetail(id,key,value) { setTest((current)=>({...current,questions:current.questions.map((item)=>item.id===id?{...item,ai_details:{...item.ai_details,[key]:value}}:item)})); }

  async function addQuestion() {
    setBusy(true); onMessage("");
    try {
      const question = await createTrainingQuestion(moduleId, { test_id: test.id, question: "New question", question_type: "multiple_choice", options: ["Option 1", "Option 2"], correct_answer: "Option 1", points: 1 });
      setTest((current) => ({ ...current, questions: [...(current.questions || []), question] }));
      onMessage("Question added. Edit it and save your changes.");
    } catch (error) { onMessage(error.message || "Could not add a question.", true); }
    finally { setBusy(false); }
  }

  async function saveQuestion(question) {
    setSavingId(question.id); onMessage("");
    const payload = { question: question.question, question_type: question.question_type, options: choiceTypes.includes(question.question_type) ? question.options : undefined, correct_answer: question.correct_answer, points: Number(question.points) || 1, sort_order: question.sort_order, ...(question.ai_details ? { ai_details: question.ai_details } : {}) };
    try {
      const saved = isUnsavedQuestion(question)
        ? await createTrainingQuestion(moduleId, { ...payload, test_id: test.id })
        : await updateTrainingQuestion(question.id, payload);
      setTest((current) => ({ ...current, questions: current.questions.map((item) => item.id === question.id ? saved : item) }));
      onMessage("Question saved.");
    } catch (error) { onMessage(error.message || "Could not save this question.", true); }
    finally { setSavingId(null); }
  }

  async function regenerateQuestion(question) {
    if(busy||savingId!=null||!test.ai_settings?.generation_job_id||test.is_published!==false)return;
    if(!window.confirm("Regenerate this selected draft question? Its previous saved version will be retained in the generation audit. Other questions remain unchanged."))return;
    const token=getApiToken();
    const reference=revisionIds.current.get(question.id)||createSubmissionReference();
    revisionIds.current.set(question.id,reference);
    setSavingId(question.id);onMessage("");
    try{
      const response=await apiRequest("admin/ai-jobs/"+test.ai_settings.generation_job_id+"/regenerate",{method:"POST",auth:token,timeoutMs:110000,body:{question_id:question.id,revision_id:reference}});
      if(getApiToken()!==token)return;
      const saved=response.job?.draft?.questions?.find((item)=>String(item.id)===String(question.id));
      if(!saved)throw new Error("The regenerated question could not be confirmed. Reload the saved draft.");
      revisionIds.current.delete(question.id);
      setTest((old)=>({...old,questions:old.questions.map((item)=>item.id===question.id?saved:item)}));
      onMessage("Question regenerated. Review the new source evidence and answer.");
    }catch(cause){if(getApiToken()===token)onMessage(cause.payload?.job?.message||cause.message,true);}
    finally{setSavingId(null);}
  }

  async function removeQuestion(question) {
    if (!window.confirm("Delete this question?")) return;
    if (isUnsavedQuestion(question)) {
      setTest((current) => ({ ...current, questions: current.questions.filter((item) => item.id !== question.id) }));
      onMessage("Unsaved question removed.");
      return;
    }
    setBusy(true); onMessage("");
    try { await deleteTrainingQuestion(question.id); setTest((current) => ({ ...current, questions: current.questions.filter((item) => item.id !== question.id) })); onMessage("Question deleted."); }
    catch (error) { onMessage(error.message || "Could not delete this question.", true); }
    finally { setBusy(false); }
  }

  async function move(index, direction) {
    if (questions.some(isUnsavedQuestion)) {
      onMessage("Save the imported questions before changing their order.", true);
      return;
    }
    const next = [...questions]; const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setBusy(true); onMessage("");
    try { const updatedTest = await reorderTrainingQuestions(test.id, next.map((item) => item.id)); setTest(updatedTest); onMessage("Question order saved."); }
    catch (error) { onMessage(error.message || "Could not reorder questions.", true); }
    finally { setBusy(false); }
  }

  return <div className="mt-5 space-y-4">{questions.map((question, index) => <fieldset key={question.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5"><legend className="sr-only">Question {index + 1}</legend><div className="flex flex-col gap-3 sm:flex-row sm:items-center"><p className="flex-1 text-xs font-bold uppercase tracking-wide text-slate-400">Question {index + 1}{isUnsavedQuestion(question) && <span className="ml-2 text-amber-700">Unsaved import</span>}</p><div className="flex items-center gap-1"><button type="button" onClick={() => move(index, -1)} disabled={busy || index === 0} aria-label={`Move question ${index + 1} up`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-white disabled:opacity-30"><ArrowUp size={16} /></button><button type="button" onClick={() => move(index, 1)} disabled={busy || index === questions.length - 1} aria-label={`Move question ${index + 1} down`} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-white disabled:opacity-30"><ArrowDown size={16} /></button><button type="button" onClick={() => removeQuestion(question)} disabled={busy} aria-label={`Delete question ${index + 1}`} className="flex h-10 w-10 items-center justify-center rounded-xl text-rose-500 hover:bg-rose-50 disabled:opacity-30"><Trash2 size={16} /></button></div></div><label className="mt-3 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Question text</span><textarea aria-label="Question text" rows={2} maxLength={2000} value={question.question || ""} onChange={(event) => patch(question.id, "question", event.currentTarget.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6" /></label><div className="mt-3 grid gap-3 sm:grid-cols-[1fr_180px]"><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Question type</span><select value={question.question_type} onChange={(event) => { const type = event.currentTarget.value; const defaults = type === "true_false" ? { options: ["True", "False"], correct_answer: "True" } : type === "multiple_select" ? { options: ["Option 1", "Option 2", "Option 3"], correct_answer: JSON.stringify(["Option 1","Option 2"]) } : choiceTypes.includes(type) ? { options: ["Option 1", "Option 2"], correct_answer: "Option 1" } : { options: null, correct_answer: "" }; setTest((current) => ({ ...current, questions: current.questions.map((item) => item.id === question.id ? { ...item, question_type: type, ...defaults } : item) })); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">{QUESTION_TYPES.map((type) => <option key={type} value={type}>{niceType(type)}</option>)}</select></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Points</span><input type="number" min="1" max="100" value={question.points || 1} onChange={(event) => patch(question.id, "points", Number(event.currentTarget.value) || 1)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label></div>{choiceTypes.includes(question.question_type) && <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold text-slate-600">Options</p><button type="button" onClick={() => patch(question.id, "options", [...(question.options || []), `Option ${(question.options || []).length + 1}`])} disabled={(question.options || []).length >= 10} className="min-h-9 rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 disabled:opacity-40">Add option</button></div><div className="mt-2 space-y-2">{(question.options || []).map((option, optionIndex) => <div key={`${question.id}-${optionIndex}`} className="flex items-center gap-2"><input value={option} onChange={(event) => { const value = event.currentTarget.value; const next = [...question.options]; next[optionIndex] = value; patch(question.id, "options", next); }} className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" /><button type="button" onClick={() => patch(question.id, "options", question.options.filter((_, i) => i !== optionIndex))} disabled={question.options.length <= 2} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-30" aria-label={`Remove option ${optionIndex + 1}`}><X size={15} /></button></div>)}</div>{question.question_type === "multiple_choice" ? <label className="mt-3 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Correct option</span><select aria-label="Correct option" value={question.correct_answer || ""} onChange={(event) => patch(question.id, "correct_answer", event.currentTarget.value)} className="min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Choose the correct option...</option>{(question.options || []).map((option, i) => <option key={`${i}-${option}`} value={option}>{option || `Option ${i + 1}`}</option>)}</select></label> : <div className="mt-3 space-y-2"><p className="text-xs font-bold">Correct options (select two or more)</p>{(question.options || []).map((option,i)=><label key={i} className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={selections(question.correct_answer).includes(option)} onChange={(e)=>{const old=selections(question.correct_answer);patch(question.id,"correct_answer",JSON.stringify(e.target.checked?[...old,option]:old.filter((value)=>value!==option)));}}/>{option}</label>)}<label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(question.ai_details?.partial_credit)} onChange={(e)=>patchDetail(question.id,"partial_credit",e.target.checked)}/>Allow partial credit</label></div>}</div>}{question.question_type === "true_false" && <label className="mt-3 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Correct answer</span><select value={question.correct_answer || ""} onChange={(event) => patch(question.id, "correct_answer", event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Choose the correct answer...</option><option>True</option><option>False</option></select></label>}{["short_answer","fill_blank"].includes(question.question_type) && <label className="mt-3 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Expected answer</span><input value={question.correct_answer || ""} onChange={(event) => patch(question.id, "correct_answer", event.currentTarget.value)} maxLength={2000} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>}{descriptiveTypes.includes(question.question_type)&&<label className="mt-3 block"><span className="text-xs font-bold">Model answer</span><textarea rows={4} maxLength={2000} value={question.correct_answer||""} onChange={(e)=>patch(question.id,"correct_answer",e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 text-sm dark:bg-slate-900"/></label>}{(question.ai_details?.format || descriptiveTypes.includes(question.question_type) || question.question_type==="fill_blank")&&<div className="mt-3 space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700"><label className="block text-xs font-bold">Difficulty<select value={question.ai_details?.difficulty||"medium"} onChange={(e)=>patchDetail(question.id,"difficulty",e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 dark:bg-slate-900"><option>easy</option><option>medium</option><option>hard</option></select></label>{["short_answer","fill_blank"].includes(question.question_type)&&<label className="block text-xs font-bold">Accepted alternatives (one per line)<textarea rows={3} value={(question.ai_details?.accepted_answers||[]).join("\n")} onChange={(e)=>patchDetail(question.id,"accepted_answers",e.target.value.split("\n").map(v=>v.trim()).filter(Boolean).slice(0,5))} className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 dark:bg-slate-900"/></label>}<label className="block text-xs font-bold">Answer explanation<textarea rows={3} maxLength={2000} value={question.ai_details?.explanation||""} onChange={(e)=>patchDetail(question.id,"explanation",e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 dark:bg-slate-900"/></label><label className="block text-xs font-bold">Marking rubric<textarea rows={4} maxLength={3000} value={question.ai_details?.rubric||""} onChange={(e)=>patchDetail(question.id,"rubric",e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-3 dark:bg-slate-900"/></label>{question.ai_details?.source_quote&&<div className="break-words text-xs"><p className="font-bold">Original source evidence: {question.ai_details.source_id}</p><p className="mt-1">{question.ai_details.source_quote}</p>{question.ai_details.edited_after_generation&&<p className="mt-1 text-amber-700">Edited after generation — verify evidence again.</p>}</div>}</div>}<div className="mt-3 flex flex-wrap justify-end gap-2">{test.ai_settings?.generation_job_id&&test.is_published===false&&!isUnsavedQuestion(question)&&<button type="button" disabled={busy||savingId!=null} onClick={()=>regenerateQuestion(question)} className="min-h-11 rounded-xl border border-blue-200 px-4 py-2 text-xs font-bold text-blue-700 dark:border-slate-700 dark:text-blue-300 disabled:opacity-50">Regenerate selected question</button>}<button type="button" onClick={() => saveQuestion(question)} disabled={savingId === question.id || busy} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 disabled:opacity-50">{savingId === question.id ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />} Save question</button></div></fieldset>)}<button type="button" onClick={addQuestion} disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-700 disabled:opacity-50"><Plus size={16} /> Add question</button></div>;
}

export default function TrainingEditor({ identifier, assessmentOnly = false, initialTab = null }) {
  const [module, setModule] = useState(null);
  const [sections, setSections] = useState([]);
  const [resources, setResources] = useState([]);
  const [tests, setTests] = useState([]);
  const [tab, setTab] = useState(initialTab || (assessmentOnly ? "Test Section" : TABS[0]));
  const tabs = assessmentOnly ? ["Test Section", "AI Assessment Engine"] : TABS;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testBusy, setTestBusy] = useState(false);
  const generationEpoch = useRef(0);
  useEffect(() => () => { generationEpoch.current++; }, [identifier]);
  const [generation, setGeneration] = useState({ sourceIds: [], transcripts: {}, count: 5, questionType: "multiple_choice" });
  const [newTest, setNewTest] = useState({ title: "", description: "", pass_percentage: 70, placement_type: "module", resource_id: "", section_id: "", duration_minutes: "", max_attempts: "", is_published: false, answer_lock_mode: "changeable" });

  const showMessage = useCallback((message, isError = false) => { setNotice(message); setNoticeError(isError); }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const item = await getAdminModule(identifier);
      if (!item?.id) throw new Error("The training module could not be found.");
      const [allResources, testData] = await Promise.all([getTrainingResources(item.id), getAdminTrainingTest(item.id)]);
      setModule(item);
      setSections(item.sections || []);
      setResources(allResources);
      setTests(testData.tests || []);
      setNewTest({ title: `${item.title} test`, description: "", pass_percentage: 70, placement_type: "module", resource_id: "", section_id: "", duration_minutes: "", max_attempts: "", is_published: false, answer_lock_mode: "changeable" });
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

  function patchTest(id, key, value) {
    setTests((current) => current.map((test) => test.id === id ? { ...test, [key]: value } : test));
  }

  async function saveTest(event, testId) {
    event.preventDefault();
    const editing = tests.find((t) => t.id === testId);
    if (!editing) return;
    setTestBusy(true); showMessage("");
    try {
      const payload = { title: editing.title, description: editing.description, pass_percentage: Number(editing.pass_percentage) || 70, is_published: editing.is_published !== false };
      if (payload.is_published && (editing.questions || []).some(isUnsavedQuestion)) {
        throw new Error("Save or remove each imported question before publishing this test.");
      }
      if (Object.hasOwn(editing, "duration_minutes")) payload.duration_minutes = editing.duration_minutes ? Number(editing.duration_minutes) : null;
      if (Object.hasOwn(editing, "max_attempts")) payload.max_attempts = editing.max_attempts ? Number(editing.max_attempts) : null;
      if (editing.answer_lock_mode) payload.answer_lock_mode = editing.answer_lock_mode;
      if (editing.placement_type) payload.placement_type = editing.placement_type;
      if (editing.placement_type === "section") payload.section_id = editing.section_id ? Number(editing.section_id) : null;
      if (editing.placement_type === "resource") payload.resource_id = editing.resource_id ? Number(editing.resource_id) : null;
      if (editing.placement_type !== "resource") payload.resource_id = null;
      const saved = await updateAdminTrainingTestById(editing.id, payload);
      setTests((current) => current.map((t) => t.id === saved.id ? { ...saved, questions: [...(saved.questions || []), ...(t.questions || []).filter(isUnsavedQuestion)] } : t));
      showMessage(payload.is_published ? "Test settings saved and published to learners." : "Draft settings saved. Review the questions before publishing.");
    } catch (requestError) { showMessage(requestError.message || "Could not save test settings.", true); }
    finally { setTestBusy(false); }
  }

  async function createTest(event) {
    event.preventDefault();
    setTestBusy(true); showMessage("");
    try {
      const payload = { ...newTest, pass_percentage: Number(newTest.pass_percentage) || 70, is_published: false, section_id: newTest.placement_type === "section" ? Number(newTest.section_id) : null, resource_id: null, duration_minutes: newTest.duration_minutes ? Number(newTest.duration_minutes) : null, max_attempts: newTest.max_attempts ? Number(newTest.max_attempts) : null };
      if (newTest.placement_type === "resource") payload.resource_id = newTest.resource_id ? Number(newTest.resource_id) : null;
      const created = await createAdminTrainingTest(module.id, payload);
      setTests((current) => [...current, created]);
      setNewTest({ title: `${module.title} test`, description: "", pass_percentage: 70, placement_type: "module", resource_id: "", section_id: "", duration_minutes: "", max_attempts: "", is_published: false, answer_lock_mode: "changeable" });
      showMessage("Test created. Add questions below.");
    } catch (requestError) { showMessage(requestError.message || "Could not create the test.", true); }
    finally { setTestBusy(false); }
  }

  async function generateTest(event) {
    event.preventDefault();
    if (testBusy) return;
    if (newTest.placement_type === "section" || newTest.duration_minutes || newTest.max_attempts) {
      showMessage("Use the AI Assessment Engine for section placement, duration or attempt limits.", true);
      setTab("AI Assessment Engine"); return;
    }
    const selectedSources = resources.filter((resource) => generation.sourceIds.includes(resource.id));
    const questionCount = Number(generation.count);
    if (selectedSources.length === 0 || selectedSources.length !== generation.sourceIds.length) {
      showMessage("Select at least one PDF or video from the AI source material list.", true);
      return;
    }
    if (!Number.isInteger(questionCount) || questionCount < 1 || questionCount > 20) {
      showMessage("Choose between 1 and 20 questions.", true);
      return;
    }
    const videos = selectedSources.filter((resource) => resource.type === "video");
    const needsAnalysis=videos.filter(resource=>!generation.transcripts[resource.id]?.trim());
    if (needsAnalysis.some(resource=>!resource.file_path&&!resource.transcript_text)) {
      showMessage("Add the actual transcript or captions for each external video link, or upload its original video to use automatic analysis.", true);
      return;
    }
    const token=getApiToken(),epoch=++generationEpoch.current;
    const active=()=>generationEpoch.current===epoch&&getApiToken()===token;
    setTestBusy(true); showMessage("");
    try {
      if(needsAnalysis.length) await prepareAssessmentVideoSources({resources:needsAnalysis,token,active,onStatus:message=>{if(active())showMessage(message);}});
      if(!active())return;
      const payload = {
        title: newTest.title || `${module.title} test`,
        placement_type: newTest.placement_type,
        source_resource_ids: generation.sourceIds,
        video_transcripts: videos.filter(resource=>generation.transcripts[resource.id]?.trim()).map((resource) => ({ resource_id: resource.id, text: generation.transcripts[resource.id] })),
        count: questionCount,
        question_type: generation.questionType,
        pass_percentage: Number(newTest.pass_percentage) || 70,
        answer_lock_mode: newTest.answer_lock_mode || "changeable",
      };
      if (newTest.placement_type === "resource") payload.resource_id = newTest.resource_id ? Number(newTest.resource_id) : null;
      const created = await generateAdminTrainingTest(module.id, payload);
      if(!active())return;
      setTests((current) => [...current, created]);
      setNewTest({ title: `${module.title} test`, description: "", pass_percentage: 70, placement_type: "module", resource_id: "", section_id: "", duration_minutes: "", max_attempts: "", is_published: false, answer_lock_mode: "changeable" });
      showMessage(`Created a draft with ${created.questions?.length || questionCount} questions from the selected PDFs/video transcripts. Review the answers, then publish the test.`);
    } catch (requestError) { if(active())showMessage(requestError.message || "Could not generate the test.", true); }
    finally { if(active())setTestBusy(false); }
  }

  async function removeTest(testToRemove) {
    if (!window.confirm(`Delete “${testToRemove.title}” and every question in it?`)) return;
    setTestBusy(true); showMessage("");
    try {
      await deleteAdminTrainingTestById(testToRemove.id);
      setTests((current) => current.filter((t) => t.id !== testToRemove.id));
      showMessage("Test deleted.");
    } catch (requestError) { showMessage(requestError.message || "Could not delete the test.", true); }
    finally { setTestBusy(false); }
  }

  if (loading) return <div className="rounded-2xl border border-white/80 bg-white/75 p-8 text-sm text-slate-500">Loading training editor...</div>;
  if (!module) return <div className="space-y-4"><Link href={assessmentOnly ? "/admin/assessments" : "/admin/trainings"} className="text-sm font-semibold text-blue-700 hover:underline">{assessmentOnly ? "← Assessment management" : "← All trainings"}</Link><div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700" role="alert">{error || "Training module not found."}<button type="button" onClick={load} className="ml-2 font-bold underline">Retry loading</button></div></div>;

  const sectionContent = <SectionEditor moduleId={module.id} sections={sections} setSections={setSections} onMessage={showMessage} />;
  const resourceContent = <ResourceEditor moduleId={module.id} sections={sections} resources={resources} setResources={setResources} onMessage={showMessage} />;

  return <div className="min-w-0 space-y-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><Link href={assessmentOnly ? "/admin/assessments" : "/admin/trainings"} className="text-sm font-semibold text-blue-700 hover:underline">{assessmentOnly ? "← Assessment management" : "← All trainings"}</Link><div className="mt-3 flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><CourseIcon name={module.icon} className="h-5 w-5" /></span><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">{assessmentOnly ? "Assessment management" : "Training editor"}</p><h2 className="break-words text-2xl font-black tracking-tight text-slate-950">{module.title}</h2></div></div></div><span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600"><Clock3 size={13} /> {module.estimated_minutes} min</span></div>
    <StatusMessage message={error} error />
    <StatusMessage message={notice} error={noticeError} />
    <div className="overflow-x-auto rounded-2xl border border-white/80 bg-white/70 p-1.5 shadow-sm backdrop-blur" role="tablist" aria-label="Training editor sections">{tabs.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`mr-1 min-h-10 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold transition sm:text-sm ${tab === item ? "bg-gradient-to-r from-blue-700 to-cyan-500 text-white shadow" : "text-slate-600 hover:bg-blue-50 hover:text-blue-700"}`}>{item}</button>)}</div>

    {tab === "Basic Info" && <section className="rounded-2xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 backdrop-blur sm:p-7"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Module settings</p><h3 className="mt-1 text-xl font-black text-slate-950">Basic information</h3></div><form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); saveModule({ title: module.title, slug: module.slug, icon: module.icon, short_description: module.short_description, estimated_minutes: Number(module.estimated_minutes), sort_order: Number(module.sort_order), is_active: Boolean(module.is_active) }); }}><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Title</span><input required maxLength={255} value={module.title || ""} onChange={(event) => updateFromEvent(event, setModule, "title")} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Slug</span><input required pattern={"[A-Za-z0-9_\\-]+"} maxLength={120} value={module.slug || ""} onChange={(event) => updateFromEvent(event, setModule, "slug", (value) => value.toLowerCase())} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /><span className="mt-1 block text-[11px] text-slate-400">Learner URL: /training/{module.slug}</span></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Icon</span><select value={module.icon || "book-open-check"} onChange={(event) => updateFromEvent(event, setModule, "icon")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">{courseIconOptions.map((icon) => <option key={icon} value={icon}>{icon}</option>)}</select></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Estimated time (minutes)</span><input type="number" min="1" max="600" required value={module.estimated_minutes || 15} onChange={(event) => updateFromEvent(event, setModule, "estimated_minutes", (value) => Number(value) || 1)} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Sort order</span><input type="number" min="0" max="10000" value={module.sort_order ?? 0} onChange={(event) => updateFromEvent(event, setModule, "sort_order", (value) => Number(value) || 0)} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Short description</span><textarea aria-label="Short description" rows={3} maxLength={500} value={module.short_description || ""} onChange={(event) => updateFromEvent(event, setModule, "short_description")} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm leading-6" /></label><div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between"><label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-slate-700"><input type="checkbox" checked={Boolean(module.is_active)} onChange={(event) => { const isActive = event.currentTarget.checked; setModule((current) => ({ ...current, is_active: isActive })); }} className="h-5 w-5 accent-blue-700" /> Module is active</label><button type="submit" disabled={saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{saving ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />} Save Basic Info</button></div></form></section>}

    {tab === "Hero Section" && <section className="rounded-2xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 backdrop-blur sm:p-7"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Learner introduction</p><h3 className="mt-1 text-xl font-black text-slate-950">Hero Section</h3><p className="mt-2 text-sm leading-6 text-slate-500">This is shown at the top of the training page, alongside the module title and time progress.</p><form className="mt-5 space-y-4" onSubmit={(event) => { event.preventDefault(); saveModule({ hero_heading: module.hero_heading || null, hero_description: module.hero_description || null }); }}><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Hero heading</span><input maxLength={255} value={module.hero_heading || ""} onChange={(event) => updateFromEvent(event, setModule, "hero_heading")} placeholder={module.title} className="min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Hero description</span><textarea aria-label="Hero description" rows={5} maxLength={4000} value={module.hero_description || ""} onChange={(event) => updateFromEvent(event, setModule, "hero_description")} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm leading-6" /></label><button type="submit" disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{saving ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />} Save Hero Section</button></form></section>}

    {tab === "Sections" && <section className="rounded-2xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 backdrop-blur sm:p-7"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Ordered learning content</p><h3 className="mt-1 text-xl font-black text-slate-950">Sections</h3><p className="mt-2 text-sm leading-6 text-slate-500">Add, edit, delete, and reorder the rich-content blocks learners see.</p><div className="mt-5">{sectionContent}</div></section>}

    {tab === "Resources" && <section className="rounded-2xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 backdrop-blur sm:p-7"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Media and downloads</p><h3 className="mt-1 text-xl font-black text-slate-950">Resources</h3><p className="mt-2 text-sm leading-6 text-slate-500">Add a URL or upload a video, PDF, or image. Drag-free up/down controls set the learner sequence.</p><div className="mt-5">{resourceContent}</div><p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900"><strong>Large uploads:</strong> Videos use a single direct request up to 1 GiB; only large documents use the existing chunk protocol. Keep this page open until the server confirms completion. Check an interrupted upload reference before retrying the original file.</p></section>}

    {tab === "AI Assessment Engine" && <AiAssessmentPanel module={module} sections={sections} resources={resources} onDraft={(draft)=>setTests((old)=>[...old.filter((item)=>item.id!==draft.id),draft])} onReview={()=>setTab("Test Section")} />}
    {tab === "Test Section" && <section className="rounded-2xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 backdrop-blur sm:p-7"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Module assessment</p><h3 className="mt-1 text-xl font-black text-slate-950">Test Section</h3><p className="mt-2 text-sm leading-6 text-slate-500">Create a draft for this module, a section, a resource, or the final assessment. Review and publish explicitly. Both assessment workspaces use the same saved records and learning requirements.</p>
      <div className="mt-4 rounded-xl border border-blue-200 p-4 dark:border-slate-700"><p className="text-sm font-bold">Advanced AI assessment generation</p><p className="mt-1 text-xs">Generate 25, 50, 100, 200 or custom counts, with mixed formats and saved progress.</p><button type="button" onClick={()=>setTab("AI Assessment Engine")} className="mt-3 min-h-11 rounded-xl bg-blue-800 px-4 py-2 text-sm font-bold text-white">Open AI Assessment Engine</button></div>
      <form onSubmit={createTest} className="mt-5 grid gap-4 rounded-2xl border border-dashed border-blue-200 bg-blue-50/40 p-4 sm:grid-cols-2 sm:p-5">
        <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Test title</span><input required maxLength={255} value={newTest.title} onChange={(event) => updateFromEvent(event, setNewTest, "title")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
        <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Description (optional)</span><textarea aria-label="Description (optional)" rows={3} value={newTest.description} onChange={(event) => updateFromEvent(event, setNewTest, "description")} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6" /></label>
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Placement</span><select aria-label="Placement" value={newTest.placement_type} onChange={(event) => { const placement = event.currentTarget.value; setNewTest((current) => ({ ...current, placement_type: placement, resource_id: "", section_id: "" })); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="module">After this module</option><option value="final">After all modules</option><option value="resource">After a specific video / PDF</option><option value="section">After a section</option></select></label>
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Pass percentage</span><input type="number" required min="1" max="100" value={newTest.pass_percentage} onChange={(event) => updateFromEvent(event, setNewTest, "pass_percentage", (value) => Number(value) || 70)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Answer selection</span><select aria-label="Answer selection" value={newTest.answer_lock_mode || "changeable"} onChange={(event) => updateFromEvent(event, setNewTest, "answer_lock_mode")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="changeable">Changeable on each attempt</option><option value="lock">Locked after the first submitted attempt</option></select></label>
        {newTest.placement_type === "resource" && <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Choose the video or PDF this test appears after</span><select value={newTest.resource_id} onChange={(event) => updateFromEvent(event, setNewTest, "resource_id")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Select a resource...</option>{resources.filter((r) => r.type !== "image").map((r) => <option key={r.id} value={r.id}>{r.title} ({r.type})</option>)}</select></label>}
        {newTest.placement_type === "section" && <label className="block sm:col-span-2"><span className="text-xs font-bold">Target section</span><select required value={newTest.section_id} onChange={(event)=>updateFromEvent(event,setNewTest,"section_id")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3"><option value="">Choose section</option>{sections.map(section=><option key={section.id} value={section.id}>{section.title}</option>)}</select></label>}
        <label className="block"><span className="text-xs font-bold">Duration (minutes, optional)</span><input type="number" min="1" max="240" value={newTest.duration_minutes} onChange={e=>updateFromEvent(e,setNewTest,"duration_minutes")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3"/></label>
        <label className="block"><span className="text-xs font-bold">Attempt limit (optional)</span><input type="number" min="1" max="100" value={newTest.max_attempts} onChange={e=>updateFromEvent(e,setNewTest,"max_attempts")} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3"/></label>
        <GenerationSources resources={resources} value={generation} onChange={setGeneration} disabled={testBusy} onMessage={showMessage} />
        <div className="mt-auto flex flex-wrap gap-2 sm:col-span-2"><button type="submit" disabled={testBusy} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Plus size={16} /> Create test</button><button type="button" onClick={generateTest} disabled={testBusy || generation.sourceIds.length === 0} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-5 py-2.5 text-sm font-bold text-violet-700 disabled:opacity-50" title="Generate questions from PDFs and automatically prepared video lesson content">{testBusy ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} />} Generate from PDFs / videos</button></div>
      </form>
      <ImportPdfPanel moduleId={module.id} tests={tests} setTests={setTests} onMessage={showMessage} />

      {tests.length === 0 && <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white/60 px-5 py-8 text-center text-sm text-slate-500">No tests yet. Create one above.</div>}
      {tests.map((test) => <div key={test.id} className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h4 className="font-extrabold text-slate-900">{test.title}{test.is_published === false && <span className="ml-2 rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800">Draft</span>}</h4><span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold text-blue-700">{test.placement_type === "module" ? "After this module" : test.placement_type === "final" ? "After all modules" : test.placement_type === "section" ? "After a section" : "After a resource"}</span></div>
        <form onSubmit={(event) => saveTest(event, test.id)} className="grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Test title</span><input required maxLength={255} value={test.title} onChange={(event) => patchTest(test.id, "title", event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
          <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Description</span><textarea aria-label="Description" rows={3} value={test.description || ""} onChange={(event) => patchTest(test.id, "description", event.currentTarget.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6" /></label>
          <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Placement</span><select aria-label="Placement" value={test.placement_type} disabled={test.placement_type === "module"} onChange={(event) => { const placement = event.currentTarget.value; setTests((current) => current.map((t) => t.id === test.id ? { ...t, placement_type: placement, resource_id: placement === "resource" ? (t.resource_id || "") : null } : t)); }} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="module">After this module</option><option value="final">After all modules</option><option value="resource">After a specific video / PDF</option><option value="section">After a section</option></select></label>
          <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Pass percentage</span><input type="number" required min="1" max="100" value={test.pass_percentage} onChange={(event) => patchTest(test.id, "pass_percentage", Number(event.currentTarget.value) || 1)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
          <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Answer selection</span><select aria-label="Answer selection" value={test.answer_lock_mode || "changeable"} onChange={(event) => patchTest(test.id, "answer_lock_mode", event.currentTarget.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="changeable">Changeable on each attempt</option><option value="lock">Locked after the first submitted attempt</option></select></label>
          {test.placement_type === "section" && <label className="block sm:col-span-2"><span className="text-xs font-bold">Target section</span><select value={test.section_id||""} onChange={(event)=>patchTest(test.id,"section_id",event.target.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 dark:bg-slate-900"><option value="">Choose section</option>{sections.map((section)=><option key={section.id} value={section.id}>{section.title}</option>)}</select></label>}
          {test.placement_type === "resource" && <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Appears after</span><select aria-label="Appears after" value={test.resource_id || ""} onChange={(event) => patchTest(test.id, "resource_id", event.currentTarget.value ? Number(event.currentTarget.value) : null)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="">Select a resource...</option>{resources.filter((r) => r.type !== "image").map((r) => <option key={r.id} value={r.id}>{r.title} ({r.type})</option>)}</select></label>}
          <label className="block"><span className="text-xs font-bold">Duration (minutes, optional)</span><input type="number" min="1" max="240" value={test.duration_minutes ?? ""} onChange={e=>patchTest(test.id,"duration_minutes",e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3"/></label>
          <label className="block"><span className="text-xs font-bold">Attempt limit (optional)</span><input type="number" min="1" max="100" value={test.max_attempts ?? ""} onChange={e=>patchTest(test.id,"max_attempts",e.target.value)} className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3"/></label>
          <label className="flex items-center gap-3 text-sm font-semibold text-slate-700 sm:col-span-2"><input type="checkbox" checked={test.is_published !== false} onChange={(event) => patchTest(test.id, "is_published", event.currentTarget.checked)} className="h-5 w-5 accent-blue-700" /> Published to learners <span className="text-xs font-normal text-slate-500">Review all questions and answers before publishing. Click Save test to apply.</span></label>
          <div className="flex flex-wrap items-end justify-between gap-2 sm:col-span-2"><div className="flex gap-2"><button type="submit" disabled={testBusy} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Save size={15} /> Save test</button><button type="button" onClick={() => removeTest(test)} disabled={testBusy} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 disabled:opacity-50"><Trash2 size={15} /> Delete</button></div></div>
        </form>
        <div className="mt-4"><QuestionEditor moduleId={module.id} test={test} setTest={(updater) => setTests((current) => current.map((t) => t.id === test.id ? (typeof updater === "function" ? updater(t) : updater) : t))} onMessage={showMessage} /></div>
        <TranslationEditor key={test.id} testId={test.id} />
        <AssessmentResults testId={test.id} />
        <AiAssessmentReviews testId={test.id} />
      </div>)}
    </section>}
  </div>;
}
