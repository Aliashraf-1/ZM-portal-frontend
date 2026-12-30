"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, FileText, Search } from "lucide-react";
import AuthGuard from "@/components/AuthGuard";
import DocumentReaderCard from "@/components/DocumentReaderCard";
import { getCurrentUser } from "@/lib/auth";
import { getTrainingCourse } from "@/lib/content";
import { recordTime } from "@/lib/progress";
import { applyTrainingHeartbeat, needsTrainingRefresh, normalizeCourse } from "@/lib/training-state.mjs";
import { getApiToken } from "@/lib/api";

const scopeKey = () => { const user = getCurrentUser(); return JSON.stringify([getApiToken(), user?.id, user?.role, user?.selectedRoleId]); };

function SectionDocuments() {
  const params = useParams();
  const courseSlug = String(params.slug || "");
  const sectionSlug = String(params.sectionSlug || "");
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("order");
  const [activeId, setActiveId] = useState(null);
  const [progressError, setProgressError] = useState("");
  const activeIdRef = useRef(null);
  const courseRef = useRef(null);
  const loadEpoch = useRef(0);
  courseRef.current = course;

  const load = useCallback(async (quiet = false) => {
    const epoch = ++loadEpoch.current;
    const scope = scopeKey();
    const current = () => epoch === loadEpoch.current && scopeKey() === scope;
    if (quiet !== true) { setLoading(true); setError(""); setCourse(null); }
    try {
      const next = normalizeCourse(await getTrainingCourse(courseSlug));
      if (!next) throw new Error("The training module is unavailable.");
      if (current()) setCourse(next);
    } catch (cause) {
      if (current()) {
        // Access changes are never hidden behind stale course data.
        if (quiet !== true || [401, 403, 404].includes(cause?.status)) {
          setCourse(null);
          setError(cause?.message || "Unable to load this section.");
        } else setProgressError("The latest resource permissions could not be refreshed.");
      }
    } finally {
      if (current()) setLoading(false);
    }
  }, [courseSlug]);

  useEffect(() => {
    let identity = scopeKey();
    load();
    const authChange = () => {
      if (identity === scopeKey()) return;
      identity = scopeKey();
      activeIdRef.current = null;
      setActiveId(null);
      setCourse(null);
      load();
    };
    const contentChange = () => load();
    window.addEventListener("zd:auth-change", authChange);
    window.addEventListener("storage", authChange);
    window.addEventListener("zd:content-change", contentChange);
    return () => {
      loadEpoch.current += 1;
      window.removeEventListener("zd:auth-change", authChange);
      window.removeEventListener("storage", authChange);
      window.removeEventListener("zd:content-change", contentChange);
    };
  }, [load]);
  const section = course?.sections.find((item) => item.slug === sectionSlug);
  const documents = useMemo(() => (section?.resources || []).filter((item) => item.type === "pdf"), [section]);
  const matches = useMemo(() => {
    const result = documents.filter((item) => item.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
    if (sort === "title") result.sort((a, b) => a.title.localeCompare(b.title));
    if (sort === "progress") result.sort((a, b) => Number(b.progressSeconds || 0) - Number(a.progressSeconds || 0));
    return result;
  }, [documents, query, sort]);

  const onReady = useCallback((id, ready) => {
    setActiveId((current) => ready ? id : current === id ? null : current);
    if (ready) activeIdRef.current = id;
    else if (activeIdRef.current === id) activeIdRef.current = null;
  }, []);

  const sectionKey = section?.slug;
  const loadedSlug = course?.slug;
  const isAdmin = getCurrentUser()?.role === "admin";

  // One timer for the section. Sample actual ready, visible intervals rather
  // than crediting the time since the last request (which included idle time).
  useEffect(() => {
    if (!loadedSlug || !sectionKey || loading || isAdmin) return undefined;
    const identity = scopeKey();
    let alive = true;
    let previous = performance.now();
    let segment = null;
    const queue = [];
    let sending = false;

    const send = async () => {
      if (sending) return;
      sending = true;
      try {
        while (queue.length) {
          const item = queue.shift();
          if (scopeKey() !== identity) continue;
          try {
            const saved = await recordTime(loadedSlug, item.seconds, sectionKey, item.id, { keepalive: true });
            if (alive && scopeKey() === identity) {
              const refresh = needsTrainingRefresh(courseRef.current, saved);
              setCourse((old) => applyTrainingHeartbeat(old, saved));
              setProgressError("");
              if (refresh) void load(true);
            }
          } catch (cause) {
            if (alive && scopeKey() === identity) {
              setProgressError("Some reading time could not be confirmed. New activity will continue saving; the uncertain interval will not be repeated.");
              if ([401, 403, 404].includes(cause?.status)) void load();
            }
          }
        }
      } finally { sending = false; }
    };
    const flush = (keepFraction = false) => {
      if (!segment) return;
      const seconds = Math.min(120, Math.floor(segment.seconds));
      if (seconds > 0) queue.push({ id: segment.id, seconds });
      segment = keepFraction ? { ...segment, seconds: segment.seconds - seconds } : null;
      if (queue.length) void send();
    };
    const tick = () => {
      const now = performance.now();
      const elapsed = Math.max(0, Math.min(2, (now - previous) / 1000));
      previous = now;
      const id = activeIdRef.current;
      const allowed = courseRef.current?.sections.find((item) => item.slug === sectionKey)?.resources.some((resource) => String(resource.id) === String(id) && resource.type === "pdf" && resource.isUnlocked !== false);
      if (scopeKey() !== identity || document.visibilityState !== "visible" || id == null || !allowed) { flush(); return; }
      if (segment?.id !== id) {
        flush();
        // Do not attribute the interval before the new document became ready.
        segment = { id, seconds: 0 };
        return;
      }
      segment.seconds += elapsed;
      if (segment.seconds >= 15) flush(true);
    };
    const timer = window.setInterval(tick, 1000);
    const visibility = () => { previous = performance.now(); if (document.visibilityState !== "visible") flush(); };
    const pageHide = () => flush();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", pageHide);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", pageHide);
      flush();
    };
  }, [loadedSlug, sectionKey, loading, isAdmin, load]);

  const backHref = `/training/${encodeURIComponent(courseSlug)}`;
  return <div className="mx-auto min-h-[65vh] max-w-6xl px-4 py-9 sm:px-6 lg:px-8">
    <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
      <Link href="/training" className="hover:text-blue-700 dark:hover:text-blue-300">Training</Link><span aria-hidden> / </span>
      <Link href={backHref} className="hover:text-blue-700 dark:hover:text-blue-300">{course?.title || "Module"}</Link><span aria-hidden> / </span>
      <span aria-current="page" className="font-semibold text-slate-800 dark:text-slate-200">{section?.title || "Documents"}</span>
    </nav>
    <Link href={backHref} className="mb-7 inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"><ArrowLeft size={16} /> Back to module</Link>
    {loading && <p role="status" className="zd-section-card rounded-2xl border p-5 text-sm">Loading section documents…</p>}
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">{error} <button type="button" onClick={() => load()} className="ml-2 font-bold underline">Retry</button></div>}
    {!loading && !error && !section && <p role="alert" className="zd-section-card rounded-xl border p-5 text-sm">This section is unavailable for your selected role or has been unpublished.</p>}
    {!loading && !error && section && <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Section document library</p><h1 className="mt-2 text-3xl font-extrabold text-slate-950 dark:text-white">{section.title}</h1><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{documents.length} PDF documents · Select one to open the focused reader.</p></div></div>
      <div className="zd-section-card mb-6 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row">
        <label className="flex min-h-11 flex-1 items-center gap-2 rounded-xl border border-slate-200 px-3 dark:border-slate-700"><Search size={16} className="text-slate-400" /><span className="sr-only">Search documents</span><input aria-label="Search documents" className="min-w-0 flex-1 bg-transparent py-2 text-sm text-slate-900 outline-none dark:text-white" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by document title" /></label>
        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">Sort by <select aria-label="Sort documents" className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" value={sort} onChange={(event) => setSort(event.target.value)}><option value="order">Admin order</option><option value="title">Title</option><option value="progress">Reading time</option></select></label>
      </div>
      {matches.length === 0 ? <div className="zd-section-card rounded-2xl border p-7 text-center"><FileText className="mx-auto text-slate-400" size={28} /><p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{documents.length ? "No documents match your search." : "This section has no PDF documents yet."}</p></div> :
      <div className="grid items-start gap-4 md:grid-cols-2">{matches.map((doc) => <div key={doc.id} className="min-w-0">{doc.isUnlocked === false && getCurrentUser()?.role !== "admin" ? <div className="zd-document-card rounded-xl border p-5 text-sm text-slate-600 dark:text-slate-300"><p className="font-bold">{doc.title}</p><p className="mt-2">Complete earlier required materials to unlock this PDF.</p></div> : <DocumentReaderCard resource={doc} isAdmin={getCurrentUser()?.role === "admin"} onReadyChange={onReady} />}</div>)}</div>}
      {progressError && <p role="status" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">{progressError}</p>}
      {activeId != null && <p className="sr-only" role="status">Reading document {activeId}</p>}
    </>}
  </div>;
}
export default function SectionDocumentsPage() { return <AuthGuard><SectionDocuments /></AuthGuard>; }
