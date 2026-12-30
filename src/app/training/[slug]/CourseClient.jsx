"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Clock3, FileText, Image as ImageIcon, LockKeyhole, Maximize2, PlayCircle, ShieldCheck, X } from "lucide-react";
import { VideoPlayer } from "vidflowx";
import "vidflowx/styles.css";
import AuthGuard from "@/components/AuthGuard";
import PdfViewer from "@/components/PdfViewer";
import { getCurrentUser } from "@/lib/auth";
import { getTrainingCourse, getTrainingTest, getTrainingTestById, submitTrainingTest, submitTrainingTestById } from "@/lib/content";
import { answerMap, applyTrainingHeartbeat, needsTrainingRefresh, normalizeCourse, normalizeTest } from "@/lib/training-state.mjs";
import { recordTime } from "@/lib/progress";
import { translateToUrdu } from "@/lib/translator";
import { CourseIcon } from "@/lib/icons";

function formatMinutes(seconds) {
  const minutes = Number(seconds || 0) / 60;
  if (minutes === 0) return "0";
  if (minutes < 1) return minutes.toFixed(1);
  return Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1);
}

function safeUrl(value) {
  const source = String(value || "").trim();
  if (!source) return "";
  if (source.startsWith("/") && !source.startsWith("//")) return source;
  try {
    const parsed = new URL(source);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? source : "";
  } catch {
    return "";
  }
}

// ---- In-module English -> Urdu translator (#5) ----
// Translates ONLY the content it wraps (a single section, PDF title, or test question) —
// never the whole module. When translated, shows BOTH the Urdu translation and the original
// English side by side (bilingual), so learners can read either language.
function TranslatableText({ text, className = "", children, bilingual = true }) {
  const [translated, setTranslated] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showEnglish, setShowEnglish] = useState(true);

  const source = text ?? children ?? "";

  useEffect(() => {
    setTranslated(null);
    setShowEnglish(true);
  }, [source]);

  const doTranslate = async () => {
    setBusy(true);
    try {
      const urdu = await translateToUrdu(source);
      setTranslated(urdu);
    } catch {
      setTranslated("Translation is unavailable right now.");
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setTranslated(null);
    setShowEnglish(true);
  };

  return (
    <span className={className}>
      {translated !== null ? (
        <span className="whitespace-pre-line">
          <span className="font-semibold text-blue-800 dark:text-blue-300">{translated}</span>
          {bilingual && showEnglish && source ? (
            <>
              {"\n"}
              <span className="text-slate-500 dark:text-slate-400">{source}</span>
            </>
          ) : null}
        </span>
      ) : (
        <span className="whitespace-pre-line">{children ?? text}</span>
      )}
      <button
        type="button"
        onClick={translated !== null ? reset : doTranslate}
        disabled={busy}
        className="ml-2 inline-flex shrink-0 items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50 dark:border-blue-700/50 dark:bg-blue-900/40 dark:text-blue-300 dark:hover:bg-blue-900/60"
      >
        {busy ? "Translating…" : translated !== null ? "EN" : "اردو"}
      </button>
    </span>
  );
}

// ---- Single-video-at-a-time controller (#3) ----
// A module-level registry shared by every <VideoResource> on the page. When one video starts
// playing, every other registered video on the page is paused. This fixes the bug where
// multiple videos could play simultaneously.
const videoRegistry = new Map();
let activeVideoKey = null;

function pauseVideo(key) {
  const entry = videoRegistry.get(key);
  if (!entry) return;
  try {
    const el = entry.api?.getVideoElement?.();
    if (el && typeof el.pause === "function") el.pause();
  } catch {
    // ignore
  }
}

function pauseAllExcept(callerKey) {
  videoRegistry.forEach((entry, key) => {
    if (key !== callerKey) pauseVideo(key);
  });
}

function useVideoController(resourceId) {
  const playerRef = useRef(null);

  const register = useCallback((api) => {
    playerRef.current = api;
    videoRegistry.set(resourceId, { api });
    return () => {
      if (videoRegistry.get(resourceId)?.api === api) videoRegistry.delete(resourceId);
      if (playerRef.current === api) playerRef.current = null;
      if (activeVideoKey === resourceId) {
        activeVideoKey = null;
      }
    };
  }, [resourceId]);

  const requestPlay = useCallback(() => {
    if (activeVideoKey && activeVideoKey !== resourceId) {
      pauseAllExcept(resourceId);
    }
    activeVideoKey = resourceId;
  }, [resourceId]);

  return { playerRef, register, requestPlay };
}

function VideoResource({ resource, isAdmin = false }) {
  const { playerRef, register, requestPlay } = useVideoController(resource.id);
  const [volume, setVolume] = useState(1);
  const [error, setError] = useState("");
  const url = safeUrl(resource.url);
  // Admins never see locked logic — every resource is unlocked for them.
  const locked = !isAdmin && resource.isUnlocked === false;
  const requiredMinutes = Number(resource.requiredMinutes || 0);
  const progressSeconds = Number(resource.progressSeconds || 0);

  if (!url) return <div className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">This video URL is invalid or unavailable.</div>;

  const syncVolume = () => {
    const video = playerRef.current?.getVideoElement?.();
    if (video && Number.isFinite(video.volume)) setVolume(video.volume);
  };

  return (
    <article className="overflow-hidden rounded-2xl border border-white/80 bg-white/80 shadow-lg shadow-blue-950/5 backdrop-blur">
      <div className="flex items-center gap-2 px-4 pt-4 text-xs font-bold uppercase tracking-[0.16em] text-blue-700"><PlayCircle size={15} /> Video lesson</div>
      <div className="mt-3 aspect-video w-full overflow-hidden bg-slate-950">
        {locked ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-slate-900 text-slate-400"><LockKeyhole size={28} /><span className="text-xs font-semibold">Locked — complete the previous resource</span></div>
        ) : (
          <VideoPlayer
            ref={register}
            src={url}
            controls
            keyboardShortcuts
            seekStep={10}
            playbackSpeeds={[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]}
            aspectRatio="16:9"
            width="100%"
            height="100%"
            responsive
            playsInline
            preload="metadata"
            theme={{ mode: "dark", colors: { primary: "#2563eb", progressFilled: "#06b6d4" }, borderRadius: 10 }}
            onError={() => setError("The video could not be loaded. Check the file or source URL.")}
            onPlay={requestPlay}
            onVolumeChange={syncVolume}
          />
        )}
      </div>
      {locked && (
        <div className="mx-4 mb-3 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
          <LockKeyhole size={14} /> Complete the previous resource to unlock this video.
        </div>
      )}
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0"><h3 className="truncate text-sm font-extrabold text-slate-900">{resource.title}</h3>
          {!isAdmin && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              {resource.durationMinutes && <span>{resource.durationMinutes} min</span>}
              {requiredMinutes > 0 && <span className="inline-flex items-center gap-1"><Clock3 size={12} /> {formatMinutes(requiredMinutes * 60)} required</span>}
              {progressSeconds > 0 && <span className="text-blue-700">{formatMinutes(progressSeconds)} spent</span>}
              {resource.isCompleted && <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 size={12} /> Done</span>}
            </div>
          )}
        </div>
        {!locked && <label className="flex min-h-11 w-full items-center gap-3 rounded-xl bg-slate-50 px-3 text-xs font-semibold text-slate-600 sm:w-52" aria-label="Video volume">
          <span>Volume</span><input type="range" min="0" max="1" step="0.05" value={volume} onChange={(event) => { const nextVolume = Number(event.currentTarget.value); setVolume(nextVolume); playerRef.current?.setVolume?.(nextVolume); }} className="h-6 min-w-0 flex-1 accent-blue-700" />
        </label>}
      </div>
      {error && <p className="px-4 pb-4 text-sm text-amber-700" role="status">{error}</p>}
    </article>
  );
}

function PdfResource({ resource, isAdmin = false, onReadyChange }) {
  const [open, setOpen] = useState(false);
  const required = Math.max(0, Number(resource.requiredMinutes || 0) * 60);
  const recorded = Math.max(0, Number(resource.progressSeconds || 0));
  const percent = required > 0 ? Math.min(100, Math.round(recorded / required * 100)) : null;

  const close = useCallback(() => {
    setOpen(false);
    onReadyChange?.(resource.id, false);
  }, [onReadyChange, resource.id]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => { if (event.key === "Escape") close(); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, close]);

  return (
    <>
      <article className="zd-document-card rounded-2xl border p-4 sm:p-5">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300"><FileText size={23} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-blue-700 dark:text-blue-300">PDF document</p>
            <h3 className="mt-1 break-words text-base font-bold text-slate-900 dark:text-slate-100">{resource.title}</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{required > 0 ? `${Math.round(required / 60)} min required reading` : "Reference material"} · {recorded > 0 ? `${Math.floor(recorded / 60)} min recorded` : "Not yet started"}</p>
          </div>
          <button type="button" onClick={() => setOpen(true)}
            aria-label={`Open ${resource.title}`}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-blue-800 px-3 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400">
            <Maximize2 size={16} /> <span className="hidden sm:inline">Read PDF</span><span className="sm:hidden">Read</span>
          </button>
        </div>
        {percent !== null && (
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400"><span>Reading progress</span><span>{percent}%</span></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-blue-100 dark:bg-slate-700"><div className="h-full rounded-full bg-blue-700 dark:bg-blue-400" style={{ width: `${percent}%` }} /></div>
          </div>
        )}
      </article>
      {open && (
        <div className="fixed inset-0 z-[80] overflow-y-auto bg-slate-950/90 p-2 sm:p-5" role="dialog" aria-modal="true" aria-label={`Reading ${resource.title}`}>
          <div className="mx-auto max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
              <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Document reader</p><h2 className="truncate text-sm font-bold text-slate-900 dark:text-white">{resource.title}</h2></div>
              <button type="button" onClick={close} autoFocus aria-label="Close PDF reader" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:text-white dark:hover:bg-slate-800"><X size={17} /> Close</button>
            </div>
            <div className="p-2 sm:p-4"><PdfViewer resource={resource} isAdmin={isAdmin} onReadyChange={onReadyChange} /></div>
          </div>
        </div>
      )}
    </>
  );
}

function ImageResource({ resource }) {
  const [open, setOpen] = useState(false);
  const url = safeUrl(resource.url);
  if (!url) return null;
  return (
    <>
      <figure className="overflow-hidden rounded-2xl border border-white/80 bg-white/80 shadow-lg shadow-blue-950/5 backdrop-blur">
        <div className="flex items-center gap-2 px-4 pt-4 text-xs font-bold uppercase tracking-[0.16em] text-blue-700"><ImageIcon size={15} /> Image resource</div>
        <button type="button" onClick={() => setOpen(true)} className="group relative mt-3 block min-h-40 w-full bg-slate-50" aria-label={`View ${resource.title}`}><img src={url} alt={resource.title || "Training reference image"} className="mx-auto max-h-[560px] w-full object-contain" loading="lazy" /><span className="absolute bottom-3 right-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/90 text-blue-700 shadow transition group-hover:scale-105"><Maximize2 size={17} /></span></button>
        <figcaption className="px-4 py-4 text-sm font-semibold text-slate-700">{resource.title}</figcaption>
      </figure>
      {open && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/90 p-4" role="dialog" aria-modal="true" aria-label={resource.title} onClick={() => setOpen(false)}><button type="button" onClick={() => setOpen(false)} className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-900" aria-label="Close image"><X size={20} /></button><img src={url} alt={resource.title || "Training reference image"} className="max-h-[88vh] max-w-full object-contain" onClick={(event) => event.stopPropagation()} /></div>}
    </>
  );
}

function ResourceSequence({ resources = [], course, isAdmin = false, onReadyChange, onTestCompleted }) {
  if (!resources.length) return <div className="rounded-2xl border border-dashed border-slate-200 bg-white/55 p-5 text-sm text-slate-500">No videos, documents, or images have been added to this section yet.</div>;
  return <div className="space-y-4">{resources.map((resource) => {
    const locked = !isAdmin && resource.isUnlocked === false;
    return <div key={resource.id} data-resource-id={resource.id} data-resource-unlocked={!locked}>
      {locked ? <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm text-slate-600"><p className="font-bold text-slate-800">{resource.title}</p><p className="mt-2"><LockKeyhole size={16} className="mr-2 inline" />Complete the required time on the earlier resources in this section to open this item.</p></div> : <>
        {resource.type === "video" && <VideoResource resource={resource} isAdmin={isAdmin} />}
        {resource.type === "pdf" && <PdfResource resource={resource} isAdmin={isAdmin} onReadyChange={onReadyChange} />}
        {resource.type === "image" && <ImageResource resource={resource} />}
        {resource.tests?.length > 0 && <ResourceTests tests={resource.tests} courseSlug={course.slug} onCompleted={onTestCompleted} />}
      </>}
    </div>;
  })}</div>;
}

function ResourceTests({ tests, courseSlug, onCompleted }) {
  return (
    <div className="mt-3 border-t border-slate-100 bg-slate-50/60 px-4 py-3">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">Test after this resource</p>
      <div className="space-y-3">{tests.map((test) => <TestRunner key={test.id} test={test} courseSlug={courseSlug} onCompleted={onCompleted} compact />)}</div>
    </div>
  );
}

function SectionContent({ section }) {
  const type = section.sectionType || "paragraph";
  const text = String(section.content || "");
  if (type === "hero") return <div className="rounded-2xl bg-gradient-to-br from-blue-700 via-blue-600 to-cyan-500 p-6 text-white shadow-lg sm:p-8"><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-100">Featured lesson</p><h2 className="mt-2 bg-gradient-to-r from-white via-cyan-100 to-blue-100 bg-clip-text text-3xl font-black tracking-tight text-transparent sm:text-4xl">{section.title}</h2>{text && <p className="mt-4 text-sm leading-7 text-blue-50 sm:text-base"><TranslatableText text={text} /></p>}</div>;
  if (type === "heading") return <div className="border-l-4 border-cyan-400 pl-4"><h2 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">{section.title}</h2>{text && <p className="mt-2 text-sm leading-7 text-slate-600"><TranslatableText text={text} /></p>}</div>;
  if (type === "callout") {
    const amber = section.calloutTone === "amber";
    return <aside className={`rounded-2xl border p-5 sm:p-6 ${amber ? "border-amber-200 bg-amber-50 text-amber-950" : "border-blue-200 bg-blue-50 text-blue-950"}`}><h2 className="text-lg font-extrabold">{section.title}</h2><p className="mt-2 text-sm leading-7"><TranslatableText text={text} /></p></aside>;
  }
  if (type === "list") {
    const items = text.split(/\r?\n/).map((item) => item.trim().replace(/^(?:[-*•]|\d+\.)\s*/, "")).filter(Boolean);
    return <div className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-md shadow-blue-950/5 backdrop-blur sm:p-6"><h2 className="text-xl font-black text-slate-950">{section.title}</h2><ul className="mt-4 space-y-3">{items.map((item, index) => <li key={`${index}-${item}`} className="flex gap-3 text-sm leading-6 text-slate-700"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500" /><TranslatableText text={item} /></li>)}</ul></div>;
  }
  return <div className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-md shadow-blue-950/5 backdrop-blur sm:p-6"><h2 className="text-xl font-black text-slate-950">{section.title}</h2><p className="mt-3 text-sm leading-7 text-slate-600"><TranslatableText text={text} /></p></div>;
}

function TestRunner({ test, courseSlug, compact = false, onCompleted, alreadyPassed = false }) {
  const [currentTest, setCurrentTest] = useState(() => normalizeTest(test));
  const [answers, setAnswers] = useState({});
  const [lockedAnswers, setLockedAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const submitting = useRef(false);

  useEffect(() => {
    let active = true;
    const initial = normalizeTest(test);
    setCurrentTest(initial);
    setAnswers({});
    setLockedAnswers({});
    setResult(null);
    setError("");
    setLoadError(false);
    if (!initial || initial.isAvailable === false) {
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    const request = initial.id ? getTrainingTestById(initial.id) : getTrainingTest(courseSlug);
    request.then((data) => {
      if (!active) return;
      const loaded = normalizeTest(data);
      if (!loaded) throw new Error("The test could not be loaded. Please reload it.");
      setCurrentTest(loaded);
      setLockedAnswers(loaded.lockedAnswers);
      setAnswers({ ...loaded.lockedAnswers });
      setResult(loaded.lastResult || null);
    }).catch((requestError) => {
      if (!active) return;
      setError(requestError.message || "Could not load your test and saved answers.");
      setLoadError(true);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
    // Counters refreshed by the page heartbeat must not reset an in-progress answer form.
  }, [test?.id, test?.isAvailable, courseSlug, reload]);

  const questions = currentTest?.questions || [];
  const locked = (id) => Object.prototype.hasOwnProperty.call(lockedAnswers, String(id));
  const allLocked = questions.length > 0 && questions.every((question) => locked(question.id));
  const attemptsRemain = currentTest?.attemptsRemaining == null || currentTest.attemptsRemaining > 0;
  const canSubmit = !loading && !loadError && currentTest?.isAvailable !== false
    && currentTest?.canSubmit !== false && !currentTest?.configurationError && questions.length > 0 && attemptsRemain;
  const canRetry = canSubmit && !allLocked;

  async function submit(event) {
    event.preventDefault();
    if (submitting.current || !canSubmit) return;
    if (questions.some((question) => !String(answers[question.id] ?? "").trim())) {
      setError("Answer every question before submitting the test.");
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const response = currentTest.id
        ? await submitTrainingTestById(currentTest.id, answers)
        : await submitTrainingTest(courseSlug, answers);
      const saved = response?.result;
      if (!saved || typeof saved !== "object" || typeof saved.passed !== "boolean") {
        throw new Error("The result could not be displayed. Reload this test to check whether your attempt was saved.");
      }
      const frozen = answerMap(saved.lockedAnswers);
      setLockedAnswers(frozen);
      setCurrentTest((current) => ({
        ...current,
        attemptsUsed: saved.attemptsUsed,
        attemptsRemaining: saved.attemptsRemaining,
        canSubmit: saved.attemptsRemaining == null || saved.attemptsRemaining > 0,
      }));
      setResult(saved);
      onCompleted?.(saved);
    } catch (requestError) {
      setError(requestError.message || "Could not submit the test. Your selected answers are still here.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function reset() {
    // Keep every frozen value selected; an empty reset leaves disabled questions unanswered.
    setAnswers({ ...lockedAnswers });
    setResult(null);
    setError("");
  }

  if (!currentTest) return null;
  const review = Array.isArray(result?.questions) ? result.questions.filter((item) => item && typeof item === "object") : [];
  const unavailable = currentTest.isAvailable === false;

  return (
    <section className={compact ? "" : "mt-9 rounded-2xl border border-white/80 bg-white/85 p-5 shadow-xl shadow-blue-950/5 backdrop-blur sm:p-7"} aria-label={currentTest.title}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Knowledge check</p>
          <h2 className="mt-1 text-xl font-black tracking-tight text-slate-950">{currentTest.title}</h2>
          {currentTest.description && <p className="mt-2 max-w-3xl whitespace-pre-line text-sm leading-6 text-slate-600">{currentTest.description}</p>}
        </div>
        <span className="shrink-0 rounded-full bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">Pass mark {currentTest.passPercentage}%</span>
      </div>
      {currentTest.maxAttempts && <p className="mt-3 text-xs font-semibold text-slate-600">Attempts used: {currentTest.attemptsUsed || 0} / {currentTest.maxAttempts}</p>}
      {alreadyPassed && !result && <p className="mt-3 text-sm font-semibold text-emerald-700">You have already passed this module test.</p>}
      {currentTest.answerLockMode === "lock" && <p className="mt-3 inline-flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800"><LockKeyhole size={14} /> Your answers become permanent after your first submitted attempt. You may change them before that submission.</p>}
      {unavailable && <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600"><LockKeyhole size={16} className="mr-2 inline" /> Complete the required training available to you to open this test.</p>}
      {loading && <p className="mt-4 text-sm text-slate-500" role="status">Loading your test and saved answers...</p>}
      {(error || currentTest.configurationError) && <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error || currentTest.configurationError}{loadError && <button type="button" onClick={() => setReload((value) => value + 1)} className="ml-3 font-bold underline">Reload test</button>}</div>}
      {!loading && !attemptsRemain && <p className="mt-3 text-sm font-semibold text-slate-600">You have used all the attempts allowed for this test. Your saved result remains available below.</p>}
      {!loading && result && (
        <div className={`mt-4 rounded-2xl border p-4 ${result.passed ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`} role="status">
          <div className="flex flex-wrap items-center gap-3">
            <span className={`text-base font-black ${result.passed ? "text-emerald-800" : "text-amber-900"}`}>{result.passed ? "Passed" : "Not passed"}</span>
            <span className="rounded-full bg-white/80 px-3 py-1.5 text-sm font-extrabold text-slate-800">Score {result.score}%</span>
            <span className="text-xs font-semibold text-slate-600">{result.earnedPoints} / {result.totalPoints} points · Required {result.passPercentage}%</span>
          </div>
          <ul className="mt-4 space-y-3">{review.map((item, index) => (
            <li key={`${item.id}-${index}`} className="rounded-xl bg-white/75 p-3 text-sm">
              <p className="font-bold text-slate-800">{typeof item.question === "string" ? item.question : "Question"}</p>
              <p className="mt-1 text-slate-600">Your answer: {typeof item.answer === "string" ? item.answer : "Unavailable"}</p>
              <p className={`mt-1 font-semibold ${item.isCorrect === true ? "text-emerald-700" : "text-rose-700"}`}>{item.isCorrect === true ? "Correct" : item.isCorrect === false ? "Incorrect" : "Result unavailable"}{Number.isFinite(item.points) ? ` · ${item.earnedPoints} / ${item.points} points` : ""}</p>
              {typeof item.correctAnswer === "string" && <p className="mt-1 text-slate-700">Correct answer: {item.correctAnswer}</p>}
            </li>
          ))}</ul>
          {result.reviewUnavailable && <p className="mt-3 text-sm text-slate-600">The score was saved, but detailed review is unavailable for this older attempt.</p>}
          {result.passed && <p className="mt-3 text-sm font-semibold text-emerald-800">{currentTest.placementType === "module" ? (result.courseCompleted ? "Your module is complete." : "Test passed. Complete the module's required learning time to finish it.") : "Test passed."}</p>}
          {!result.passed && canRetry && <button type="button" onClick={reset} className="mt-3 min-h-11 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white">Retry test</button>}
          {!result.passed && allLocked && <p className="mt-3 text-sm font-semibold text-amber-900">Your submitted answers are locked. Contact an administrator if this attempt needs review.</p>}
        </div>
      )}
      {!loading && !loadError && !unavailable && !result && !currentTest.configurationError && (
        <form onSubmit={submit} className="mt-4 space-y-3">
          {questions.map((question, index) => {
            const frozen = locked(question.id);
            const disabled = frozen || busy || !canSubmit;
            return (
              <fieldset key={question.id} disabled={disabled} className={`rounded-2xl border p-4 ${frozen ? "border-amber-200 bg-amber-50/40" : "border-slate-200 bg-slate-50/70"}`}>
                <legend className="sr-only">Question {index + 1}</legend>
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-400">Question {index + 1} · {question.points} {question.points === 1 ? "point" : "points"}{frozen && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-700">Locked</span>}</p>
                <h3 className="mt-2 text-base font-extrabold leading-6 text-slate-900"><TranslatableText text={question.question} /></h3>
                {(question.questionType === "multiple_choice" || question.questionType === "true_false") && <div className="mt-3 grid gap-2">{(question.questionType === "true_false" ? ["True", "False"] : question.options).map((option) => (
                  <label key={option} className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 py-3 text-sm ${disabled ? "cursor-not-allowed border-slate-200 bg-white/60 text-slate-500" : "cursor-pointer border-slate-200 bg-white text-slate-700 hover:border-blue-200"} ${answers[question.id] === option ? "border-blue-400 bg-blue-50 text-blue-800" : ""}`}>
                    <input type="radio" name={`q-${question.id}-${currentTest.id}`} value={option} checked={answers[question.id] === option} onChange={(event) => { const value = event.currentTarget.value; setAnswers((current) => ({ ...current, [question.id]: value })); }} className="h-4 w-4 accent-blue-700" />{option}
                  </label>
                ))}</div>}
                {question.questionType === "short_answer" && <label className="mt-3 block"><span className="sr-only">Answer to question {index + 1}</span><input type="text" maxLength={4000} value={answers[question.id] ?? ""} onChange={(event) => { const value = event.currentTarget.value; setAnswers((current) => ({ ...current, [question.id]: value })); }} className="min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm" placeholder="Type your answer" autoComplete="off" /></label>}
              </fieldset>
            );
          })}
          <button type="submit" disabled={busy || !canSubmit} className="min-h-12 w-full rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-900/10 disabled:opacity-60 sm:w-auto">{busy ? "Checking answers..." : "Submit test"}</button>
        </form>
      )}
    </section>
  );
}

function TrainingTest({ course, onCompleted }) {
  return course.test ? <TestRunner test={course.test} courseSlug={course.slug} onCompleted={onCompleted} alreadyPassed={course.testPassed} /> : null;
}

function CourseView({ slug }) {
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [progressError, setProgressError] = useState("");
  const courseRef = useRef(null);
  const pageEpoch = useRef(0);
  const refreshEpoch = useRef(0);
  const visibleResources = useRef(new Map());
  const readyResources = useRef(new Map());
  const playingVideos = useRef(new Set());
  courseRef.current = course;
  const isAdmin = Boolean(getCurrentUser()?.role === "admin");

  const onResourceReady = useCallback((resourceId, ready) => {
    readyResources.current.set(String(resourceId), Boolean(ready));
  }, []);

  // Only one video plays at a time. A visible video earns resource time while playing.
  useEffect(() => {
    const resourceKey = (target) => target?.closest?.("[data-resource-id]")?.getAttribute("data-resource-id");
    const onPlay = (event) => {
      const target = event.target;
      if (target?.tagName !== "VIDEO") return;
      document.querySelectorAll("video").forEach((other) => {
        if (other !== target) other.pause();
      });
      const key = resourceKey(target);
      if (key) playingVideos.current.add(key);
    };
    const onPause = (event) => {
      const key = resourceKey(event.target);
      if (key) playingVideos.current.delete(key);
    };
    document.addEventListener("playing", onPlay, true);
    document.addEventListener("pause", onPause, true);
    document.addEventListener("ended", onPause, true);
    document.addEventListener("waiting", onPause, true);
    return () => {
      document.removeEventListener("playing", onPlay, true);
      document.removeEventListener("pause", onPause, true);
      document.removeEventListener("ended", onPause, true);
      document.removeEventListener("waiting", onPause, true);
      playingVideos.current.clear();
    };
  }, []);

  const loadCourse = useCallback(async () => {
    const epoch = ++pageEpoch.current;
    setLoading(true);
    setError("");
    try {
      if (!getCurrentUser()) throw new Error("Please sign in to continue.");
      const item = normalizeCourse(await getTrainingCourse(slug));
      if (!item) throw new Error("The training data could not be loaded. Please try again.");
      if (epoch === pageEpoch.current) setCourse(item);
    } catch (requestError) {
      if (epoch === pageEpoch.current) {
        setCourse(null);
        setError(requestError.message || "Could not load this training.");
      }
    } finally {
      if (epoch === pageEpoch.current) setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadCourse();
    window.addEventListener("zd:content-change", loadCourse);
    return () => {
      pageEpoch.current += 1;
      window.removeEventListener("zd:content-change", loadCourse);
    };
  }, [loadCourse]);

  const refreshCourse = useCallback(async () => {
    const epoch = pageEpoch.current;
    const refresh = ++refreshEpoch.current;
    try {
      const item = normalizeCourse(await getTrainingCourse(slug));
      if (item && epoch === pageEpoch.current && refresh === refreshEpoch.current) setCourse(item);
    } catch {
      // Saved counters remain visible; the next saved progress update can refresh access again.
    }
  }, [slug]);

  const resourceSignature = course ? [...course.resources, ...course.sections.flatMap((section) => section.resources)]
    .map((resource) => `${resource.id}:${resource.isUnlocked !== false}`).join(",") : "";

  useEffect(() => {
    visibleResources.current.clear();
    if (loading || !course?.slug || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const id = entry.target.getAttribute("data-resource-id");
        if (entry.isIntersecting && entry.intersectionRatio > 0) visibleResources.current.set(id, entry.intersectionRatio);
        else visibleResources.current.delete(id);
      }
    }, { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] });
    document.querySelectorAll('[data-resource-id][data-resource-unlocked="true"]').forEach((node) => observer.observe(node));
    return () => {
      observer.disconnect();
      visibleResources.current.clear();
    };
  }, [course?.slug, resourceSignature, loading]);

  // This is the page's only heartbeat. A second PDF timer used to compete with it for
  // the same elapsed seconds. Attribute each visible interval once and flush on a scope change.
  useEffect(() => {
    if (loading || !course?.slug || isAdmin) return undefined;
    const courseSlug = course.slug;
    const userId = getCurrentUser()?.id;
    let mounted = true;
    let lastTick = performance.now();
    let segment = null;
    const queue = [];
    let sending = false;

    const scope = () => {
      const current = courseRef.current;
      if (!current || current.slug !== courseSlug || document.visibilityState !== "visible") return null;
      const candidates = [
        ...current.resources.map((resource) => ({ resource, section: null })),
        ...current.sections.flatMap((section) => section.resources.map((resource) => ({ resource, section }))),
      ].filter(({ resource }) => resource.isUnlocked !== false && visibleResources.current.has(String(resource.id)));
      candidates.sort((left, right) => (visibleResources.current.get(String(right.resource.id)) || 0) - (visibleResources.current.get(String(left.resource.id)) || 0));
      const selected = candidates[0];
      if (!selected) return { key: "course", resourceId: null, sectionSlug: null };
      const { resource, section } = selected;
      const id = String(resource.id);
      if (resource.type === "pdf" && !readyResources.current.get(id)) return null;
      if (resource.type === "video" && !playingVideos.current.has(id)) return null;
      return { key: `resource:${id}`, resourceId: resource.id, sectionSlug: section?.slug || null };
    };

    const send = async () => {
      if (sending) return;
      sending = true;
      try {
        while (queue.length) {
          const pending = queue.shift();
          if (getCurrentUser()?.id !== userId) continue;
          const controller = new AbortController();
          const timeout = window.setTimeout(() => controller.abort(), 20000);
          try {
            const saved = await recordTime(courseSlug, pending.seconds, pending.sectionSlug, pending.resourceId, { keepalive: true, signal: controller.signal });
            if (mounted) {
              const shouldRefresh = needsTrainingRefresh(courseRef.current, saved);
              setCourse((current) => applyTrainingHeartbeat(current, saved));
              setProgressError("");
              if (shouldRefresh) void refreshCourse();
            }
          } catch {
            // A lost response may already have been saved: never replay that interval.
            if (mounted) setProgressError("Some learning time could not be saved. Check your connection; new activity will continue saving automatically.");
          } finally {
            window.clearTimeout(timeout);
          }
        }
      } finally {
        sending = false;
      }
    };

    const enqueue = (keepFraction = false) => {
      if (!segment) return;
      const seconds = Math.min(120, Math.floor(segment.seconds));
      if (seconds > 0) queue.push({ ...segment, seconds });
      segment = keepFraction ? { ...segment, seconds: segment.seconds - seconds } : null;
      if (queue.length) void send();
    };

    const tick = () => {
      const now = performance.now();
      // Do not backfill background throttling, suspended tabs or long inactive gaps.
      const elapsed = Math.max(0, Math.min(2, (now - lastTick) / 1000));
      lastTick = now;
      const active = scope();
      if (!active) { enqueue(); return; }
      if (segment && segment.key !== active.key) enqueue();
      segment ||= { ...active, seconds: 0 };
      segment.seconds += elapsed;
      if (segment.seconds >= 15) enqueue(true);
    };

    const onVisibility = () => {
      lastTick = performance.now();
      if (document.visibilityState !== "visible") enqueue();
    };
    const onPageHide = () => enqueue();
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      enqueue();
    };
  }, [course?.slug, isAdmin, refreshCourse, loading]);

  const onTestCompleted = (result) => {
    setCourse((current) => current ? {
      ...current,
      testPassed: result.testPassed,
      timeCompleted: result.timeCompleted,
      isCompleted: result.courseCompleted,
    } : current);
    window.dispatchEvent(new CustomEvent("zd:progress-change", { detail: result }));
    void refreshCourse();
  };

  if (loading) return <div className="mx-auto min-h-[55vh] max-w-5xl px-4 py-20 text-center text-sm font-semibold text-slate-500">Loading training...</div>;
  if (!course) return <section className="mx-auto max-w-4xl px-4 py-12"><div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800" role="alert">{error || "Training not found."}</div><Link href="/training" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm font-semibold text-slate-700"><ArrowLeft size={15} /> Back to training</Link></section>;

  const targetMinutes = Math.max(0, Number(course.estimatedMinutes || 0));
  const progressPercent = targetMinutes === 0 ? 100 : Math.min(100, Math.round((Number(course.progressSeconds || 0) / (targetMinutes * 60)) * 100));
  const sections = course.sections || course.subsections || [];
  const moduleResources = course.resources || [];

  const allResources = [
    ...moduleResources.map((r) => ({ ...r, _section: null })),
    ...sections.flatMap((s) => (s.resources || []).map((r) => ({ ...r, _section: s }))),
  ];
  const allCompleted = allResources.filter((r) => r.isCompleted).length;

  return (
    <section className="mx-auto max-w-6xl px-4 py-9 sm:px-6 lg:px-8 lg:py-12">
      <Link href="/training" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-blue-200 hover:text-blue-700"><ArrowLeft size={15} /> All training</Link>
      <header className="animate-fade-up relative mt-4 overflow-hidden rounded-2xl border border-white/80 bg-white/80 p-5 shadow-xl shadow-blue-950/5 backdrop-blur sm:p-8">
        <div className="absolute -right-20 -top-28 h-72 w-72 rounded-full bg-cyan-100/60 blur-3xl" />
        <div className="relative grid gap-6 md:grid-cols-[1fr_230px] md:items-start">
          <div className="flex min-w-0 items-start gap-4"><span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-50 to-cyan-100 text-blue-700 sm:h-16 sm:w-16"><CourseIcon name={course.icon} className="h-8 w-8" /></span><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[0.17em] text-blue-700">Training module</p><h1 className="mt-1 break-words text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">{course.title}</h1><p className="mt-3 bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-600 bg-clip-text text-2xl font-black leading-tight text-transparent sm:text-3xl">{course.heroHeading || course.title}</p><p className="mt-3 max-w-3xl whitespace-pre-line text-sm font-semibold leading-7 text-slate-700 sm:text-base">{course.heroDescription || ""}</p>{course.overview && <p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-7 text-slate-600">{course.overview}</p>}</div></div>
          {!isAdmin && <div className="rounded-2xl border border-blue-100 bg-blue-50/80 p-4 sm:p-5"><div className="flex items-center justify-between gap-2"><p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-700"><Clock3 size={14} /> Time spent</p>{course.isCompleted ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800"><CheckCircle2 size={13} /> Complete</span> : <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600">In progress</span>}</div><p className="mt-2 text-xl font-black text-slate-900">{formatMinutes(course.progressSeconds)} <span className="text-sm font-semibold text-slate-500">/ {targetMinutes} min</span></p><div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white"><div className={`h-full rounded-full transition-all duration-700 ${course.timeCompleted ? "bg-emerald-500" : "bg-gradient-to-r from-blue-700 to-cyan-500"}`} style={{ width: `${progressPercent}%` }} /></div><p className="mt-2 text-xs leading-5 text-slate-500">{course.testRequired ? (course.testPassed ? "Test passed · " : "Pass the test and ") : ""}{course.timeCompleted ? "Time requirement met" : "Time is saved while this page is open"}</p></div>}
        </div>
      </header>

      {isAdmin && (
        <div className="mt-4 flex items-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-semibold text-indigo-800"><ShieldCheck size={16} /> Admin view: all modules, resources, and tests are unlocked — no time or sequence restrictions apply.</div>
      )}

      {error && <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm font-medium text-amber-800" role="status">{error}</div>}

      {progressError && <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-800" role="status">{progressError}</div>}

      {/* User-facing progress graph: per-resource completion across the module */}
      {!isAdmin && allResources.length > 0 && (
        <section className="mt-6 rounded-2xl border border-white/80 bg-white/80 p-5 shadow-lg shadow-blue-950/5 backdrop-blur">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Resource completion</p>
          <p className="mt-1 text-sm text-slate-500">{allCompleted} of {allResources.length} resources completed in sequence.</p>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100">
            {allResources.map((resource) => {
              const width = 100 / allResources.length;
              return <div key={resource.id} title={resource.title} className={`h-full ${resource.isCompleted ? "bg-emerald-500" : resource.isUnlocked ? "bg-gradient-to-r from-blue-700 to-cyan-500" : "bg-slate-300"}`} style={{ width: `${width}%` }} />;
            })}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500"><span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Completed</span><span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Unlocked</span><span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-slate-300" /> Locked</span></div>
        </section>
      )}

      {sections.length > 0 && <section className="mt-8 space-y-3" aria-label="Training sections">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-300">Learning library</p><h2 className="mt-1 text-2xl font-extrabold text-slate-950 dark:text-slate-100">Explore by section</h2></div><span className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-500 dark:border-slate-700 dark:text-slate-300">{sections.length} sections</span></div>
        {sections.map((section) => {
          const pdfCount = (section.resources || []).filter((resource) => resource.type === "pdf").length;
          return <details key={section.id || section.slug} className="zd-section-card group overflow-hidden rounded-2xl border" open={sections.length === 1 ? true : undefined}>
            <summary className="flex cursor-pointer list-none items-center gap-4 p-4 transition hover:bg-blue-50/50 dark:hover:bg-slate-800/70 sm:p-5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-300"><FileText size={22} /></div>
              <div className="min-w-0 flex-1"><h3 className="text-base font-bold text-slate-950 dark:text-white">{section.title}</h3><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{section.resources?.length || 0} learning materials · {pdfCount} PDF documents</p></div>
              <span className="text-sm font-semibold text-blue-700 dark:text-blue-300 group-open:hidden">Browse</span><span className="hidden text-sm font-semibold text-blue-700 dark:text-blue-300 group-open:inline">Close</span>
            </summary>
            <div className="space-y-4 border-t border-slate-200 p-4 dark:border-slate-700 sm:p-5">
              <SectionContent section={section} />
              {section.resources?.length > 0 && <ResourceSequence resources={section.resources} course={course} isAdmin={isAdmin} onReadyChange={onResourceReady} onTestCompleted={onTestCompleted} />}
            </div>
          </details>;
        })}
      </section>}
      {!sections.length && course.overview && <section className="mt-8"><SectionContent section={{ title: "Module overview", content: course.overview, sectionType: "paragraph" }} /></section>}
      {moduleResources.length > 0 && <section className="mt-8"><div className="mb-4"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Ordered learning materials</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">{course.title} resources</h2></div><ResourceSequence resources={moduleResources} course={course} isAdmin={isAdmin} onReadyChange={onResourceReady} onTestCompleted={onTestCompleted} /></section>}

      <TrainingTest key={`${course.slug}-${course.test?.id || "none"}`} course={course} onCompleted={onTestCompleted} />

      {course.finalTest && (
        <section className="mt-9 rounded-2xl border border-white/80 bg-white/85 p-5 shadow-xl shadow-blue-950/5 backdrop-blur sm:p-7">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-700">Capstone · after all modules</p>
          <TestRunner test={course.finalTest} courseSlug={course.slug} onCompleted={onTestCompleted} compact />
        </section>
      )}

      {course.isCompleted && <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm font-semibold text-emerald-800 sm:flex-row sm:items-center"><CheckCircle2 size={19} /> Training complete: both the required time and assessment are passed.{" "}<Link href="/training" className="inline-flex min-h-11 items-center rounded-xl bg-white px-4 py-2.5 font-bold text-emerald-800 sm:ml-auto">Continue to your learning path</Link></div>}
      <div className="mt-8 flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-r from-blue-800 to-cyan-600 p-5 text-white sm:flex-row sm:items-center sm:p-6"><div><p className="text-lg font-extrabold">Ready for the next step?</p><p className="mt-1 text-sm text-blue-50">Your course time is saved to your account automatically.</p></div><div className="flex flex-wrap gap-2"><Link href="/training" className="min-h-11 rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/20">Training overview</Link><Link href="/apply" className="min-h-11 rounded-xl bg-white px-4 py-3 text-sm font-bold text-blue-800 transition hover:bg-blue-50">Apply for a role</Link></div></div>
    </section>
  );
}

export default function CourseClient({ slug }) {
  return <AuthGuard><CourseView slug={slug} /></AuthGuard>;
}
