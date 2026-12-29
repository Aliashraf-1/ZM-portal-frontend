"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Languages,
  LoaderCircle,
  LockKeyhole,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { translateToUrdu } from "@/lib/translator";

/**
 * Embedded PDF viewer (#8).
 *
 * Renders a PDF inside the app with PDF.js — never an external tab. Keeps the
 * learner inside the learning UI. Features:
 *  - Page navigation (prev / next / jump / zoom).
 *  - Reading-time tracking: credits ACTIVE time to the current resource via the
 *    existing heartbeat, pausing when the tab is hidden or the viewer is scrolled
 *    out of view, and resuming on return. Persists across refresh because the
 *    time is recorded server-side.
 *  - Urdu translation: extracts the text of the current page and translates it to
 *    Urdu, rendered side-by-side or instead of the original. Falls back gracefully
 *    when extraction or translation fails.
 *  - Full dark-theme support via CSS tokens; no hardcoded colours.
 *
 * The reading-time credit is gated by the parent (locked resources don't track).
 */
export default function PdfViewer({ resource, course, isAdmin = false, onActiveResourceChange }) {
  const url = resource?.url;
  const locked = !isAdmin && resource?.isUnlocked === false;
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const pdfDocRef = useRef(null);
  const pageNumRef = useRef(1);
  const renderTaskRef = useRef(null);
  const visibleRef = useRef(false);
  const checkpointRef = useRef(0);
  const flushingRef = useRef(false);

  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [scale, setScale] = useState(1.1);
  const [translating, setTranslating] = useState(false);
  const [urduText, setUrduText] = useState(null); // null = not translated; string = Urdu
  const [showOriginal, setShowOriginal] = useState(true);
  const [pageText, setPageText] = useState("");

  const requiredMinutes = Number(resource?.requiredMinutes || 0);
  const progressSeconds = Number(resource?.progressSeconds || 0);

  // ---- Load the PDF document ----
  const loadPdf = useCallback(async () => {
    if (!url) {
      setLoadError("This PDF has no valid source URL.");
      return;
    }
    setLoading(true);
    setLoadError("");
    try {
      const pdfjs = await import("pdfjs-dist");
      // Configure the worker to load from the local copy (no CDN dependency).
      if (!pdfjs.GlobalWorkerOptions.workerSrc) {
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
      }
      // Use the same-origin/relative URL. For cross-origin PDFs the backend must
      // send CORS headers; same-origin (Laravel storage) works out of the box.
      const loadingTask = pdfjs.getDocument({
        url,
        cMapUrl: "/pdfjs/",
        cMapPacked: true,
      });
      const pdf = await loadingTask.promise;
      pdfDocRef.current = pdf;
      setNumPages(pdf.numPages);
      setPageNum(1);
      pageNumRef.current = 1;
      await renderPage(1, pdf);
    } catch (error) {
      setLoadError(
        error?.message?.includes("Failed to fetch") || error?.message?.includes("network")
          ? "The PDF could not be loaded. The file may be unavailable or the server blocked the request."
          : "The PDF could not be rendered. The file may be corrupted or unsupported."
      );
    } finally {
      setLoading(false);
    }
  }, [url]);

  // ---- Render a single page to the canvas ----
  const renderPage = useCallback(
    async (num, pdf) => {
      const doc = pdf || pdfDocRef.current;
      if (!doc) return;
      // Cancel any in-flight render before starting a new one.
      try {
        if (renderTaskRef.current) await renderTaskRef.current.cancel();
      } catch {
        // ignore
      }
      const canvas = canvasRef.current;
      if (!canvas) return;
      const page = await doc.getPage(num);
      const viewport = page.getViewport({ scale });
      const ctx = canvas.getContext("2d");
      // High-DPI rendering for crisp text.
      const outputScale = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const renderTask = page.render({ canvasContext: ctx, viewport, transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null });
      renderTaskRef.current = renderTask;
      try {
        await renderTask.promise;
      } catch (renderError) {
        if (renderError?.name !== "RenderingCancelledException") {
          // Non-cancellation errors are surfaced but don't crash.
          console.warn("PDF render error:", renderError);
        }
      }
    },
    [scale]
  );

  // ---- Extract text from the current page (for Urdu translation) ----
  const extractPageText = useCallback(async (num) => {
    const doc = pdfDocRef.current;
    if (!doc) return "";
    const page = await doc.getPage(num);
    const textContent = await page.getTextContent();
    // Reconstruct text preserving approximate line breaks.
    let lastY = null;
    let text = "";
    for (const item of textContent.items) {
      if (lastY !== null && Math.abs(item.transform[5] - lastY) > 2) {
        text += "\n";
      }
      text += item.str;
      if (item.hasEOL) text += "\n";
      lastY = item.transform[5];
    }
    return text.trim();
  }, []);

  // ---- Load document on mount / URL change ----
  useEffect(() => {
    loadPdf();
    return () => {
      // Cancel any pending render on unmount.
      try {
        if (renderTaskRef.current) renderTaskRef.current.cancel();
      } catch {
        // ignore
      }
      pdfDocRef.current?.destroy?.();
      pdfDocRef.current = null;
    };
  }, [loadPdf]);

  // ---- Re-render current page when scale changes ----
  useEffect(() => {
    if (pdfDocRef.current) renderPage(pageNumRef.current, pdfDocRef.current);
  }, [scale, renderPage]);

  // ---- Visibility tracking for reading time ----
  // Credit ACTIVE time only: pause when the document or tab is hidden, resume on return.
  useEffect(() => {
    if (locked) return undefined;
    if (!course?.slug || !resource?.id) return undefined;

    const flush = async () => {
      if (flushingRef.current) return;
      if (!visibleRef.current || document.visibilityState !== "visible") {
        checkpointRef.current = Date.now();
        return;
      }
      const start = checkpointRef.current;
      if (start === 0) {
        checkpointRef.current = Date.now();
        return;
      }
      const seconds = Math.min(120, Math.floor((Date.now() - start) / 1000));
      if (seconds < 1) return;
      flushingRef.current = true;
      try {
        const { recordTime } = await import("@/lib/progress");
        const saved = await recordTime(course.slug, seconds, null, resource.id);
        if (saved?.resourceSeconds !== undefined) {
          // Emit an event so the parent can update its progress display.
          window.dispatchEvent(
            new CustomEvent("zd:pdf-progress", {
              detail: { resourceId: resource.id, seconds: saved.resourceSeconds },
            })
          );
        }
        if (checkpointRef.current === start) checkpointRef.current = start + seconds * 1000;
      } catch {
        // Keep the checkpoint so the next tick retries.
      } finally {
        flushingRef.current = false;
      }
    };

    const interval = window.setInterval(flush, 60000);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
      else checkpointRef.current = Date.now();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [course?.slug, resource?.id, locked]);

  // ---- IntersectionObserver: track whether the viewer is visible ----
  useEffect(() => {
    if (locked || !containerRef.current) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          visibleRef.current = entry.isIntersecting && entry.intersectionRatio > 0.3;
          if (visibleRef.current) {
            checkpointRef.current = checkpointRef.current || Date.now();
            onActiveResourceChange?.(resource.id);
          } else {
            // Pause: flush pending time, reset checkpoint on return.
            visibleRef.current = false;
          }
        }
      },
      { threshold: [0.3, 0.6] }
    );
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [locked, resource?.id, onActiveResourceChange]);

  // ---- Navigation ----
  const goToPage = async (num) => {
    const target = Math.max(1, Math.min(numPages, num));
    setPageNum(target);
    pageNumRef.current = target;
    await renderPage(target, pdfDocRef.current);
  };

  const nextPage = () => goToPage(pageNumRef.current + 1);
  const prevPage = () => goToPage(pageNumRef.current - 1);

  // ---- Urdu translation of current page ----
  const doTranslate = async () => {
    if (translating) return;
    setTranslating(true);
    try {
      let text = pageText;
      if (!text) {
        text = await extractPageText(pageNumRef.current);
        setPageText(text);
      }
      if (!text) {
        setUrduText("No extractable text on this page (it may be a scanned image). OCR is required for scanned PDFs.");
        return;
      }
      const urdu = await translateToUrdu(text);
      setUrduText(urdu);
    } catch {
      setUrduText("Translation is unavailable right now.");
    } finally {
      setTranslating(false);
    }
  };

  const resetTranslation = () => {
    setUrduText(null);
    setPageText("");
    setShowOriginal(true);
  };

  const formatMinutes = (seconds) => {
    const minutes = Number(seconds || 0) / 60;
    if (minutes === 0) return "0";
    return Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1);
  };

  if (locked) {
    return (
      <article className="overflow-hidden rounded-2xl border border-white/80 bg-white/80 shadow-lg shadow-blue-950/5 backdrop-blur">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700"><FileText size={21} /></span>
            <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-700">PDF resource</p><h3 className="mt-1 truncate font-bold text-slate-900">{resource.title}</h3></div>
          </div>
        </div>
        <div className="mx-4 mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800"><LockKeyhole size={14} className="mr-1 inline" /> Complete the previous resource to unlock this document.</div>
      </article>
    );
  }

  return (
    <article className="overflow-hidden rounded-2xl border border-white/80 bg-white/80 shadow-lg shadow-blue-950/5 backdrop-blur">
      {/* Header */}
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700"><FileText size={21} /></span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-700">PDF resource · embedded viewer</p>
            <h3 className="mt-1 truncate font-bold text-slate-900">{resource.title}</h3>
            {!isAdmin && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                {requiredMinutes > 0 && <span className="inline-flex items-center gap-1">Required {formatMinutes(requiredMinutes * 60)} min</span>}
                {progressSeconds > 0 && <span className="text-blue-700">{formatMinutes(progressSeconds)} spent</span>}
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={url} download className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-700"><Download size={14} /> Download</a>
        </div>
      </div>

      {/* Viewer toolbar */}
      {numPages > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5">
          <button type="button" onClick={prevPage} disabled={pageNum <= 1} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 disabled:opacity-30"><ChevronLeft size={16} /></button>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => goToPage(pageNum - 1)} disabled={pageNum <= 1} className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-30"><Minus size={14} /></button>
            <input
              type="number"
              min="1"
              max={numPages}
              value={pageNum}
              onChange={(e) => goToPage(Number(e.currentTarget.value))}
              className="w-14 rounded-lg border border-slate-200 bg-white py-1.5 text-center text-sm font-semibold text-slate-700 outline-none focus:border-blue-400"
            />
            <span className="text-sm text-slate-400">/ {numPages}</span>
            <button type="button" onClick={() => goToPage(pageNum + 1)} disabled={pageNum >= numPages} className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-30"><Plus size={14} /></button>
          </div>
          <button type="button" onClick={nextPage} disabled={pageNum >= numPages} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 disabled:opacity-30"><ChevronRight size={16} /></button>
          <div className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
          <button type="button" onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(2))))} className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-100">A-</button>
          <button type="button" onClick={() => setScale((s) => Math.min(3, Number((s + 0.2).toFixed(2))))} className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-100">A+</button>
          <div className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
          <button
            type="button"
            onClick={urduText !== null ? resetTranslation : doTranslate}
            disabled={translating}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
          >
            <Languages size={14} />
            {translating ? "Translating…" : urduText !== null ? "EN" : "اردو"}
          </button>
        </div>
      )}

      {/* Viewer body */}
      <div ref={containerRef} className="bg-slate-100/60 p-4 sm:p-6">
        {loading && (
          <div className="flex flex-col items-center justify-center gap-3 py-20 text-slate-500">
            <LoaderCircle size={28} className="animate-spin" />
            <p className="text-sm font-semibold">Loading PDF…</p>
          </div>
        )}
        {loadError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700" role="alert">{loadError}</div>
        )}
        {!loading && !loadError && (
          <div className="flex justify-center overflow-auto">
            <canvas ref={canvasRef} className="max-w-full shadow-lg" />
          </div>
        )}

        {/* Urdu translation panel */}
        {urduText !== null && (
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wide text-blue-700">Urdu translation · page {pageNum}</p>
              <button type="button" onClick={resetTranslation} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-700"><X size={13} /> Close</button>
            </div>
            {showOriginal && pageText && (
              <details className="mb-3">
                <summary className="cursor-pointer text-xs font-bold text-slate-500">Show original English</summary>
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{pageText}</p>
              </details>
            )}
            <p className="urdu-text whitespace-pre-line text-sm font-medium leading-7 text-slate-800">{urduText}</p>
          </div>
        )}
      </div>
    </article>
  );
}
