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
import { getApiToken } from "@/lib/api";
import { isProtectedPdfUrl, pdfDownloadName, pdfErrorMessage, privatePdfHeaders } from "@/lib/pdf-access.mjs";

/**
 * PDF.js rendering stays in this component. CourseClient owns the single reading
 * heartbeat and combines onReadyChange with resource visibility before crediting time.
 */
export default function PdfViewer({ resource, isAdmin = false, onReadyChange }) {
  const source = typeof resource?.url === "string" ? resource.url.trim() : "";
  const url = /^(?:https?:\/\/|blob:|\/(?!\/))/i.test(source) ? source : "";
  const resourceId = resource?.id;
  const locked = !isAdmin && resource?.isUnlocked === false;
  const viewportRef = useRef(null);
  const canvasRef = useRef(null);
  const pdfDocRef = useRef(null);
  const renderTaskRef = useRef(null);
  const translationIdRef = useRef(0);
  const readyCallbackRef = useRef(onReadyChange);
  const downloadRequestRef = useRef(null);
  const downloadUrlsRef = useRef(new Map());
  const protectedPdf = isProtectedPdfUrl(url, resourceId, typeof window === "undefined" ? "" : window.location.origin);

  const [documentState, setDocumentState] = useState(null);
  const [pageNum, setPageNum] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [viewportWidth, setViewportWidth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [renderError, setRenderError] = useState("");
  const [retry, setRetry] = useState(0);
  const [scale, setScale] = useState(1);
  const [translating, setTranslating] = useState(false);
  const [urduText, setUrduText] = useState(null);
  const [pageText, setPageText] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  // Do not render a previous resource's document during a URL or lock transition.
  const pdfDocument = !locked && documentState?.url === url && documentState?.resourceId === resourceId
    ? documentState.pdf
    : null;
  const numPages = pdfDocument?.numPages || 0;
  const requiredMinutes = Number(resource?.requiredMinutes || 0);
  const progressSeconds = Number(resource?.progressSeconds || 0);
  const viewerError = loadError || renderError;

  useEffect(() => { readyCallbackRef.current = onReadyChange; }, [onReadyChange]);

  const reportReady = useCallback((ready) => {
    readyCallbackRef.current?.(resourceId, ready);
  }, [resourceId]);

  const resetTranslation = useCallback(() => {
    translationIdRef.current += 1;
    setUrduText(null);
    setPageText("");
    setTranslating(false);
  }, []);

  // Keep the viewport measurable while loading; the canvas remains mounted throughout.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (locked || !viewport) return undefined;
    const measure = () => setViewportWidth(Math.floor(viewport.clientWidth));
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [locked]);

  useEffect(() => {
    let cancelled = false;
    let loadingTask = null;
    let ownedDocument = null;
    pdfDocRef.current = null;
    setDocumentState(null);
    setPageNum(1);
    setPageInput("1");
    setLoadError("");
    setRenderError("");
    setRendering(false);
    setLoading(!locked);
    setDownloading(false);
    setDownloadError("");
    resetTranslation();
    reportReady(false);

    if (!locked) {
      if (!url) {
        setLoadError("This PDF has no valid source URL.");
        setLoading(false);
      } else {
        (async () => {
          try {
            const pdfjs = await import("pdfjs-dist");
            if (cancelled) return;
            // Hostinger serves .mjs assets as text/plain. A module worker must have
            // JavaScript MIME, so build hooks copy the matching ES module to .js.
            // The versioned filename also prevents a stale worker after upgrades.
            pdfjs.GlobalWorkerOptions.workerSrc = `/pdfjs/pdf.worker-${pdfjs.version}.min.js`;
            loadingTask = pdfjs.getDocument({
              url,
              ...(protectedPdf ? { httpHeaders: privatePdfHeaders(getApiToken()) } : {}),
              cMapUrl: "/pdfjs/cmaps/",
              cMapPacked: true,
              standardFontDataUrl: "/pdfjs/standard_fonts/",
            });
            ownedDocument = await loadingTask.promise;
            if (cancelled) return;
            pdfDocRef.current = ownedDocument;
            setDocumentState({ pdf: ownedDocument, url, resourceId });
          } catch (error) {
            if (cancelled) return;
            setLoadError(pdfErrorMessage(error));
          } finally {
            if (!cancelled) setLoading(false);
          }
        })();
      }
    }

    return () => {
      cancelled = true;
      translationIdRef.current += 1;
      renderTaskRef.current?.cancel();
      if (pdfDocRef.current === ownedDocument) pdfDocRef.current = null;
      // Destroy the loading task too, including a request that has not resolved yet.
      if (loadingTask) void loadingTask.destroy().catch(() => {});
      downloadRequestRef.current?.abort();
      downloadRequestRef.current = null;
      for (const [objectUrl, timer] of downloadUrlsRef.current) {
        clearTimeout(timer);
        URL.revokeObjectURL(objectUrl);
      }
      downloadUrlsRef.current.clear();
      reportReady(false);
    };
  }, [url, resourceId, locked, retry, reportReady, resetTranslation, protectedPdf]);

  // A committed document state starts rendering after the canvas has mounted. Each
  // render waits for cancellation of its predecessor before reusing that same canvas.
  useEffect(() => {
    if (!pdfDocument || viewportWidth <= 0) return undefined;
    let cancelled = false;
    let renderTask = null;
    const previousTask = renderTaskRef.current;
    previousTask?.cancel();
    setRendering(true);
    setRenderError("");
    reportReady(false);

    (async () => {
      try {
        if (previousTask) await previousTask.promise.catch(() => {});
        if (cancelled) return;
        const page = await pdfDocument.getPage(pageNum);
        if (cancelled || pdfDocRef.current !== pdfDocument) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const naturalViewport = page.getViewport({ scale: 1 });
        const fitScale = Math.min(1.1, viewportWidth / naturalViewport.width);
        const viewport = page.getViewport({ scale: fitScale * scale });
        const outputScale = Math.min(window.devicePixelRatio || 1, 2);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas rendering is not available.");
        canvas.width = Math.max(1, Math.floor(viewport.width * outputScale));
        canvas.height = Math.max(1, Math.floor(viewport.height * outputScale));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        renderTask = page.render({
          canvasContext: context,
          viewport,
          transform: outputScale === 1 ? null : [outputScale, 0, 0, outputScale, 0, 0],
        });
        renderTaskRef.current = renderTask;
        await renderTask.promise;
        if (!cancelled) reportReady(true);
      } catch (error) {
        if (!cancelled && error?.name !== "RenderingCancelledException") {
          setRenderError("This page could not be displayed. Retry the PDF or download the document.");
          reportReady(false);
        }
      } finally {
        if (renderTaskRef.current === renderTask) renderTaskRef.current = null;
        if (!cancelled) setRendering(false);
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
      reportReady(false);
    };
  }, [pdfDocument, pageNum, scale, viewportWidth, reportReady]);

  useEffect(() => {
    setPageInput(String(pageNum));
    resetTranslation();
  }, [pageNum, pdfDocument, resetTranslation]);

  function goToPage(num) {
    if (!numPages || !Number.isFinite(num)) {
      setPageInput(String(pageNum));
      return;
    }
    const target = Math.max(1, Math.min(numPages, Math.trunc(num)));
    if (target !== pageNum) resetTranslation();
    setPageInput(String(target));
    setPageNum(target);
  }

  function commitPageInput() {
    if (!pageInput.trim()) setPageInput(String(pageNum));
    else goToPage(Number(pageInput));
  }

  const nextPage = () => {
    resetTranslation();
    setPageNum((current) => Math.min(numPages, current + 1));
  };
  const prevPage = () => {
    resetTranslation();
    setPageNum((current) => Math.max(1, current - 1));
  };

  async function doTranslate() {
    const pdf = pdfDocRef.current;
    if (translating || !pdf || loading || rendering || viewerError) return;
    const translationId = ++translationIdRef.current;
    setTranslating(true);
    try {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const text = content.items
        .filter((item) => typeof item.str === "string")
        .map((item) => `${item.str}${item.hasEOL ? "\n" : " "}`)
        .join("")
        .trim();
      if (translationId !== translationIdRef.current) return;
      setPageText(text);
      if (!text) {
        setUrduText("No extractable text on this page. Scanned PDFs need text recognition before they can be translated.");
        return;
      }
      const translated = await translateToUrdu(text);
      if (translationId === translationIdRef.current) setUrduText(translated);
    } catch {
      if (translationId === translationIdRef.current) setUrduText("Translation is unavailable right now.");
    } finally {
      if (translationId === translationIdRef.current) setTranslating(false);
    }
  }

  async function downloadPrivatePdf() {
    if (!protectedPdf || locked || downloadRequestRef.current) return;
    const controller = new AbortController();
    downloadRequestRef.current = controller;
    setDownloading(true);
    setDownloadError("");
    try {
      // A normal anchor cannot send the Sanctum bearer token. Fetch only the exact
      // same-origin protected resource endpoint, then download a temporary blob.
      const response = await fetch(url, {
        headers: privatePdfHeaders(getApiToken()),
        credentials: "same-origin",
        cache: "no-store",
        redirect: "error",
        signal: controller.signal,
      });
      if (!response.ok) throw Object.assign(new Error("PDF download failed"), { status: response.status });
      if (!/^application\/pdf\b/i.test(response.headers.get("Content-Type") || "")) {
        throw Object.assign(new Error("Unexpected PDF response"), { name: "InvalidPDFException" });
      }
      const blob = await response.blob();
      if (controller.signal.aborted || downloadRequestRef.current !== controller) return;
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = pdfDownloadName(resource?.title);
      document.body.append(anchor);
      try { anchor.click(); } finally {
        anchor.remove();
        const timer = setTimeout(() => {
          URL.revokeObjectURL(objectUrl);
          downloadUrlsRef.current.delete(objectUrl);
        }, 1000);
        downloadUrlsRef.current.set(objectUrl, timer);
      }
    } catch (error) {
      if (!controller.signal.aborted && downloadRequestRef.current === controller) {
        setDownloadError(pdfErrorMessage(error, "downloaded"));
      }
    } finally {
      if (downloadRequestRef.current === controller) {
        downloadRequestRef.current = null;
        setDownloading(false);
      }
    }
  }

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
          {url && (protectedPdf
            ? <button type="button" onClick={downloadPrivatePdf} disabled={downloading} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-700 disabled:opacity-50"><Download size={14} /> {downloading ? "Downloading…" : "Download"}</button>
            : <a href={url} download className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-700"><Download size={14} /> Download</a>)}
        </div>
      </div>
      {downloadError && <p role="alert" className="mx-4 mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{downloadError}</p>}

      {/* Viewer toolbar */}
      {numPages > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2.5">
          <button type="button" onClick={prevPage} disabled={pageNum <= 1} aria-label="Previous PDF page" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 disabled:opacity-30"><ChevronLeft size={16} /></button>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min="1"
              max={numPages}
              step="1"
              value={pageInput}
              aria-label="PDF page number"
              onChange={(event) => setPageInput(event.currentTarget.value)}
              onBlur={commitPageInput}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); commitPageInput(); } }}
              className="w-14 rounded-lg border border-slate-200 bg-white py-1.5 text-center text-sm font-semibold text-slate-700 outline-none focus:border-blue-400"
            />
            <span className="text-sm text-slate-400">/ {numPages}</span>
          </div>
          <button type="button" onClick={nextPage} disabled={pageNum >= numPages} aria-label="Next PDF page" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 disabled:opacity-30"><ChevronRight size={16} /></button>
          <div className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
          <button type="button" onClick={() => setScale((current) => Math.max(0.6, Number((current - 0.2).toFixed(2))))} disabled={scale <= 0.6} aria-label="Zoom PDF out" className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 disabled:opacity-30"><Minus size={14} /></button>
          <span className="text-xs text-slate-500">{Math.round(scale * 100)}%</span>
          <button type="button" onClick={() => setScale((current) => Math.min(3, Number((current + 0.2).toFixed(2))))} disabled={scale >= 3} aria-label="Zoom PDF in" className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 disabled:opacity-30"><Plus size={14} /></button>
          <div className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
          <button
            type="button"
            onClick={urduText !== null ? resetTranslation : doTranslate}
            disabled={translating || loading || rendering || Boolean(viewerError)}
            aria-label={urduText !== null ? "Close PDF translation" : "Translate PDF page to Urdu"}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
          >
            <Languages size={14} />
            {translating ? "Translating…" : urduText !== null ? "EN" : "اردو"}
          </button>
        </div>
      )}

      <div className="bg-slate-100/60 p-4 sm:p-6">
        {(loading || rendering) && (
          <div className="flex items-center justify-center gap-3 py-6 text-slate-500" role="status">
            <LoaderCircle size={24} className="animate-spin" />
            <p className="text-sm font-semibold">{loading ? "Loading PDF…" : "Rendering page…"}</p>
          </div>
        )}
        {viewerError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700" role="alert">
            <p>{viewerError}</p>
            <button type="button" onClick={() => setRetry((current) => current + 1)} className="mt-3 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-bold">Retry PDF</button>
          </div>
        )}
        <div ref={viewportRef} className="max-h-[75vh] overflow-auto [scrollbar-gutter:stable]" aria-busy={loading || rendering}>
          <canvas
            ref={canvasRef}
            className="mx-auto shadow-lg"
            role="img"
            aria-label={`${resource.title || "PDF document"}, page ${pageNum}`}
            style={{ display: loading || viewerError ? "none" : "block", visibility: rendering ? "hidden" : "visible" }}
          />
        </div>

        {/* Urdu translation panel */}
        {urduText !== null && (
          <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wide text-blue-700">Urdu translation · page {pageNum}</p>
              <button type="button" onClick={resetTranslation} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-700"><X size={13} /> Close</button>
            </div>
            {pageText && (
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
