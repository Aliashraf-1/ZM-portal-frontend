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
import { normalizeCourse } from "@/lib/training-state.mjs";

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
  const activeIdRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const next = normalizeCourse(await getTrainingCourse(courseSlug));
      if (!next) throw new Error("The training module is unavailable.");
      setCourse(next);
    } catch (cause) {
      setError(cause?.message || "Unable to load this section.");
    } finally {
      setLoading(false);
    }
  }, [courseSlug]);

  useEffect(() => { load(); }, [load]);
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

  // Heartbeats run only while the selected PDF page has rendered and this tab is
  // visible. The backend caps credited time to real elapsed time and rechecks access.
  useEffect(() => {
    if (!course || !section) return undefined;
    let alive = true;
    const userId = getCurrentUser()?.id;
    let previous = performance.now();
    const tick = () => {
      const now = performance.now();
      const elapsed = Math.floor((now - previous) / 1000);
      previous = now;
      const id = activeIdRef.current;
      if (!alive || !id || document.visibilityState !== "visible" || getCurrentUser()?.id !== userId || elapsed < 1) return;
      recordTime(course.slug, Math.min(elapsed, 120), section.slug, id).catch(() => {});
    };
    const timer = window.setInterval(tick, 20000);
    const visibility = () => { previous = performance.now(); };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      activeIdRef.current = null;
    };
  }, [course, section]);

  const backHref = `/training/${encodeURIComponent(courseSlug)}`;
  return <div className="mx-auto min-h-[65vh] max-w-6xl px-4 py-9 sm:px-6 lg:px-8">
    <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
      <Link href="/training" className="hover:text-blue-700 dark:hover:text-blue-300">Training</Link><span aria-hidden> / </span>
      <Link href={backHref} className="hover:text-blue-700 dark:hover:text-blue-300">{course?.title || "Module"}</Link><span aria-hidden> / </span>
      <span aria-current="page" className="font-semibold text-slate-800 dark:text-slate-200">{section?.title || "Documents"}</span>
    </nav>
    <Link href={backHref} className="mb-7 inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"><ArrowLeft size={16} /> Back to module</Link>
    {loading && <p role="status" className="zd-section-card rounded-2xl border p-5 text-sm">Loading section documents…</p>}
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">{error} <button type="button" onClick={load} className="ml-2 font-bold underline">Retry</button></div>}
    {!loading && !error && !section && <p role="alert" className="zd-section-card rounded-xl border p-5 text-sm">This section is unavailable for your selected role or has been unpublished.</p>}
    {!loading && !error && section && <>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Section document library</p><h1 className="mt-2 text-3xl font-extrabold text-slate-950 dark:text-white">{section.title}</h1><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{documents.length} PDF documents · Select one to open the focused reader.</p></div></div>
      <div className="zd-section-card mb-6 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row">
        <label className="flex min-h-11 flex-1 items-center gap-2 rounded-xl border border-slate-200 px-3 dark:border-slate-700"><Search size={16} className="text-slate-400" /><span className="sr-only">Search documents</span><input aria-label="Search documents" className="min-w-0 flex-1 bg-transparent py-2 text-sm text-slate-900 outline-none dark:text-white" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by document title" /></label>
        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">Sort by <select aria-label="Sort documents" className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" value={sort} onChange={(event) => setSort(event.target.value)}><option value="order">Admin order</option><option value="title">Title</option><option value="progress">Reading time</option></select></label>
      </div>
      {matches.length === 0 ? <div className="zd-section-card rounded-2xl border p-7 text-center"><FileText className="mx-auto text-slate-400" size={28} /><p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{documents.length ? "No documents match your search." : "This section has no PDF documents yet."}</p></div> :
      <div className="grid items-start gap-4 md:grid-cols-2">{matches.map((doc) => <div key={doc.id} className="min-w-0">{doc.isUnlocked === false && getCurrentUser()?.role !== "admin" ? <div className="zd-document-card rounded-xl border p-5 text-sm text-slate-600 dark:text-slate-300"><p className="font-bold">{doc.title}</p><p className="mt-2">Complete earlier required materials to unlock this PDF.</p></div> : <DocumentReaderCard resource={doc} isAdmin={getCurrentUser()?.role === "admin"} onReadyChange={onReady} />}</div>)}</div>}
      {activeId != null && <p className="sr-only" role="status">Reading document {activeId}</p>}
    </>}
  </div>;
}
export default function SectionDocumentsPage() { return <AuthGuard><SectionDocuments /></AuthGuard>; }
