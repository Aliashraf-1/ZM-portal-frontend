"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FileText, Maximize2, X } from "lucide-react";
import PdfViewer from "@/components/PdfViewer";

export default function DocumentReaderCard({ resource, isAdmin = false, onReadyChange }) {
  const [open, setOpen] = useState(false);
  const openerRef = useRef(null);
  const dialogRef = useRef(null);
  const required = Math.max(0, Number(resource.requiredMinutes || 0) * 60);
  const recorded = Math.max(0, Number(resource.progressSeconds || 0));
  const percent = required > 0 ? Math.min(100, Math.floor(recorded / required * 100)) : null;

  const close = useCallback(() => {
    setOpen(false);
    onReadyChange?.(resource.id, false);
    window.requestAnimationFrame(() => openerRef.current?.focus());
  }, [onReadyChange, resource.id]);

  useEffect(() => {
    if (!open) return undefined;
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Native modal top layer prevents ancestor clipping, traps focus, and
    // makes underlying controls inert on mobile and desktop.
    if (!dialog.open) dialog.showModal();
    document.querySelectorAll("video").forEach((video) => video.pause());
    return () => { if (dialog.open) dialog.close(); document.body.style.overflow = previousOverflow; };
  }, [open]);

  return (
    <>
      <article className="zd-document-card rounded-2xl border p-4 sm:p-5">
        <div className="flex min-w-0 flex-wrap items-start gap-3 sm:flex-nowrap sm:gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300"><FileText size={23} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-blue-700 dark:text-blue-300">PDF document</p>
            <h3 className="mt-1 [overflow-wrap:anywhere] text-base font-bold text-slate-900 dark:text-slate-100">{resource.title}</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{required > 0 ? `${Math.round(required / 60)} min required reading` : "Reference material"} · {recorded > 0 ? `${Math.floor(recorded / 60)} min recorded` : "Not yet started"}</p>
          </div>
          <button ref={openerRef} type="button" onClick={() => setOpen(true)}
            aria-label={`Open ${resource.title}`}
            className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-800 sm:w-auto px-3 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400">
            <Maximize2 size={16} /> <span className="">Read PDF</span>
          </button>
        </div>
        {percent !== null && (
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400"><span>Reading progress</span><span>{percent}% · {Math.floor(Math.max(0, required - recorded) / 60)}m {Math.floor(Math.max(0, required - recorded) % 60)}s left</span></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-blue-100 dark:bg-slate-700"><div className="h-full rounded-full bg-blue-700 dark:bg-blue-400" style={{ width: `${percent}%` }} /></div>
          </div>
        )}
      </article>
      {open && (
        <dialog ref={dialogRef} onCancel={(event) => { event.preventDefault(); close(); }} data-pdf-reader-id={resource.id} className="zd-reader-dialog fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-slate-950/90 p-2 sm:p-5" aria-modal="true" aria-label={`Reading ${resource.title}`}>
          <div className="mx-auto max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
              <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Document reader</p><h2 className="truncate text-sm font-bold text-slate-900 dark:text-white">{resource.title}</h2></div>
              <button type="button" onClick={close} autoFocus aria-label="Close PDF reader" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:text-white dark:hover:bg-slate-800"><X size={17} /> Close</button>
            </div>
            <div className="p-2 sm:p-4"><PdfViewer resource={resource} isAdmin={isAdmin} onReadyChange={onReadyChange} /></div>
          </div>
        </dialog>
      )}
    </>
  );
}

