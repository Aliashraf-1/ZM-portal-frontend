"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Clock3, Image as ImageIcon, LockKeyhole, Maximize2, PlayCircle, ShieldCheck, X } from "lucide-react";
import { VideoPlayer } from "vidflowx";
import "vidflowx/styles.css";
import AuthGuard from "@/components/AuthGuard";
import PdfViewer from "@/components/PdfViewer";
import { getCurrentUser } from "@/lib/auth";
import { getTrainingCourse, getLockedAnswers, submitTrainingTest, submitTrainingTestById } from "@/lib/content";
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
  if (source.startsWith("/")) return source;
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

function VideoResource({ resource, course, isAdmin = false }) {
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
      {resource.tests?.length > 0 && <ResourceTests tests={resource.tests} courseSlug={course.slug} />}
    </article>
  );
}

function PdfResource({ resource, course, isAdmin = false, onActiveResourceChange }) {
  // Embedded PDF viewer (#8): renders inside the app, never an external tab.
  // The viewer tracks ACTIVE reading time and credits it to this resource.
  return <PdfViewer resource={resource} course={course} isAdmin={isAdmin} onActiveResourceChange={onActiveResourceChange} />;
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

function ResourceSequence({ resources = [], course, isAdmin = false, onActiveResourceChange }) {
  if (!resources.length) return <div className="rounded-2xl border border-dashed border-slate-200 bg-white/55 p-5 text-sm text-slate-500">No videos, documents, or images have been added to this section yet.</div>;
  return <div className="space-y-4">{resources.map((resource) => {
    if (resource.type === "video") return <div key={resource.id} data-resource-id={resource.id}><VideoResource resource={resource} course={course} isAdmin={isAdmin} /></div>;
    if (resource.type === "pdf") return <div key={resource.id} data-resource-id={resource.id}><PdfResource resource={resource} course={course} isAdmin={isAdmin} onActiveResourceChange={onActiveResourceChange} /></div>;
    if (resource.type === "image") return <div key={resource.id} data-resource-id={resource.id}><ImageResource resource={resource} /></div>;
    return null;
  })}</div>;
}

function ResourceTests({ tests, courseSlug }) {
  return (
    <div className="mt-3 border-t border-slate-100 bg-slate-50/60 px-4 py-3">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">Test after this resource</p>
      <div className="space-y-3">{tests.map((test) => <TestRunner key={test.id} test={test} courseSlug={courseSlug} compact />)}</div>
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

function TestRunner({ test, courseSlug, compact = false }) {
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Answer-locking (#5): locked answers are frozen and rendered as permanently
  // selected. The backend enforces the lock; this is the UI side.
  const [lockedAnswers, setLockedAnswers] = useState({});
  const [lockModeActive, setLockModeActive] = useState(false);
  const isById = test.placementType && test.placementType !== "module";

  // Fetch locked answers on mount so they survive a page refresh and render
  // as permanently selected. Only by-ID tests have the locked-answers endpoint.
  useEffect(() => {
    if (!isById || !test.id) return;
    let active = true;
    getLockedAnswers(test.id)
      .then((data) => {
        if (!active) return;
        setLockedAnswers(data.lockedAnswers || {});
        setLockModeActive(data.locked);
        // Pre-populate answers with locked values so they render as selected.
        setAnswers((current) => ({ ...current, ...(data.lockedAnswers || {}) }));
      })
      .catch(() => {
        // If the endpoint is unavailable, proceed without locking (backend still enforces).
      });
    return () => { active = false; };
  }, [isById, test.id]);

  // A question is locked if a locked answer exists for it.
  const isLocked = (questionId) => {
    const qid = String(questionId);
    return Object.prototype.hasOwnProperty.call(lockedAnswers, qid) && lockedAnswers[qid] !== "";
  };

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      // When locked, the backend requires the locked answers be unchanged.
      // We submit the current answers (locked ones are pre-populated and
      // cannot be changed in the UI, so they match the stored values).
      const response = isById
        ? await submitTrainingTestById(test.id, answers)
        : await submitTrainingTest(courseSlug, answers);
      setResult(response.result);
    } catch (requestError) {
      setError(requestError.message || "Could not submit the test.");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setAnswers({});
    setResult(null);
    setError("");
  }

  return (
    <section className={compact ? "" : "mt-9 rounded-2xl border border-white/80 bg-white/85 p-5 shadow-xl shadow-blue-950/5 backdrop-blur sm:p-7"}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Knowledge check</p><h2 className="mt-1 text-xl font-black tracking-tight text-slate-950">{test.title}</h2>{test.description && <p className="mt-2 max-w-3xl whitespace-pre-line text-sm leading-6 text-slate-600">{test.description}</p>}</div><span className="shrink-0 rounded-full bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">Pass mark {test.passPercentage}%</span></div>
      {lockModeActive && <p className="mt-3 inline-flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800"><LockKeyhole size={14} /> One-time selection: your chosen answers are locked and cannot be changed.</p>}
      {result && <div className={`mt-4 rounded-2xl border p-4 ${result.passed ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`} role="status"><div className="flex flex-wrap items-center gap-3"><span className={`text-base font-black ${result.passed ? "text-emerald-800" : "text-amber-900"}`}>{result.passed ? "Passed" : "Not quite — try again"}</span><span className="rounded-full bg-white/80 px-3 py-1.5 text-sm font-extrabold text-slate-800">Score {result.score}%</span></div>{result.passed ? <p className="mt-3 text-sm font-semibold text-emerald-800">Test passed.</p> : <button type="button" onClick={reset} className="mt-3 min-h-11 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white">Retry test</button>}</div>}
      {error && <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</div>}
      {!result && <form onSubmit={submit} className="mt-4 space-y-3">{test.questions?.map((question, index) => {
        const locked = isLocked(question.id);
        return (
        <fieldset key={question.id} className={`rounded-2xl border p-4 ${locked ? "border-amber-200 bg-amber-50/40" : "border-slate-200 bg-slate-50/70"}`}>
        <legend className="sr-only">Question {index + 1}</legend>
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-400">Question {index + 1} · {question.points} {question.points === 1 ? "point" : "points"}{locked && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700"><LockKeyhole size={10} /> Locked</span>}</p>
        <h3 className="mt-2 text-base font-extrabold leading-6 text-slate-900"><TranslatableText text={question.question} /></h3>
        {question.questionType === "multiple_choice" && <div className="mt-3 grid gap-2">{(question.options || []).map((option) => <label key={option} className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 py-3 text-sm ${locked ? "cursor-not-allowed border-slate-200 bg-white/60 text-slate-500" : "cursor-pointer border-slate-200 bg-white text-slate-700 hover:border-blue-200"} ${answers[question.id] === option ? "border-blue-400 bg-blue-50 text-blue-800" : ""}`}><input type="radio" name={`q-${question.id}-${test.id}`} value={option} checked={answers[question.id] === option} disabled={locked} onChange={(event) => { const value = event.currentTarget.value; setAnswers((current) => ({ ...current, [question.id]: value })); }} className="h-4 w-4 accent-blue-700" />{option}</label>)}</div>}
        {question.questionType === "true_false" && <div className="mt-3 grid grid-cols-2 gap-3">{["True", "False"].map((option) => <button key={option} type="button" disabled={locked} aria-pressed={answers[question.id] === option} onClick={() => setAnswers((current) => ({ ...current, [question.id]: option }))} className={`min-h-12 rounded-xl border px-4 py-3 text-sm font-bold transition ${answers[question.id] === option ? "border-blue-600 bg-blue-50 text-blue-800" : "border-slate-200 bg-white text-slate-600 hover:border-blue-200"} ${locked ? "cursor-not-allowed opacity-60" : ""}`}>{option}</button>)}</div>}
        {question.questionType === "short_answer" && <label className="mt-3 block"><span className="sr-only">Answer</span><input type="text" value={answers[question.id] || ""} disabled={locked} onChange={(event) => { const value = event.currentTarget.value; setAnswers((current) => ({ ...current, [question.id]: value })); }} className={`min-h-12 w-full rounded-xl border bg-white px-3 py-3 text-sm ${locked ? "border-amber-200 text-slate-500" : "border-slate-200"}`} placeholder="Type your answer" autoComplete="off" /></label>}
      </fieldset>
        );
      })}<button type="submit" disabled={busy || test.questions?.length === 0} className="min-h-12 w-full rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-900/10 disabled:opacity-60 sm:w-auto">{busy ? "Checking answers..." : "Submit test"}</button></form>}
    </section>
  );
}

function TrainingTest({ course, onCompleted }) {
  const test = course.test;
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Answer-locking (#5) — same as TestRunner: fetch locked answers on mount.
  const [lockedAnswers, setLockedAnswers] = useState({});
  const [lockModeActive, setLockModeActive] = useState(false);
  if (!test) return null;

  useEffect(() => {
    if (!test?.id) return;
    let active = true;
    getLockedAnswers(test.id)
      .then((data) => {
        if (!active) return;
        setLockedAnswers(data.lockedAnswers || {});
        setLockModeActive(data.locked);
        setAnswers((current) => ({ ...current, ...(data.lockedAnswers || {}) }));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [test?.id]);

  const isLocked = (questionId) => {
    const qid = String(questionId);
    return Object.prototype.hasOwnProperty.call(lockedAnswers, qid) && lockedAnswers[qid] !== "";
  };

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await submitTrainingTest(course.slug, answers);
      setResult(response.result);
      onCompleted(response.result);
    } catch (requestError) {
      setError(requestError.message || "Could not submit the test.");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setAnswers({});
    setResult(null);
    setError("");
  }

  return (
    <section className="mt-9 rounded-2xl border border-white/80 bg-white/85 p-5 shadow-xl shadow-blue-950/5 backdrop-blur sm:p-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Knowledge check</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">{test.title}</h2>{test.description && <p className="mt-2 max-w-3xl whitespace-pre-line text-sm leading-6 text-slate-600">{test.description}</p>}</div><span className="shrink-0 rounded-full bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">Pass mark {test.passPercentage}%</span></div>
      {course.testPassed && !result && <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-700"><CheckCircle2 size={17} /> You have passed this test.</p>}
      {lockModeActive && <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800"><LockKeyhole size={14} /> One-time selection: your chosen answers are locked and cannot be changed.</p>}
      {error && <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</div>}
      {result ? <div className={`mt-5 rounded-2xl border p-5 ${result.passed ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`} role="status"><div className="flex flex-wrap items-center gap-3"><span className={`text-lg font-black ${result.passed ? "text-emerald-800" : "text-amber-900"}`}>{result.passed ? "Passed" : "Not quite — try again"}</span><span className="rounded-full bg-white/80 px-3 py-1.5 text-sm font-extrabold text-slate-800">Score {result.score}%</span><span className="text-xs font-semibold text-slate-600">Required {result.passPercentage}%</span></div><ul className="mt-4 space-y-3">{result.questions.map((item) => <li key={item.id} className="rounded-xl bg-white/75 p-3 text-sm"><p className="font-bold text-slate-800">{item.question}</p><p className={`mt-1 ${item.isCorrect ? "text-emerald-700" : "text-rose-700"}`}>{item.isCorrect ? "Correct" : `Your answer: ${item.answer}`}</p>{!item.isCorrect && <p className="mt-1 text-sm font-semibold text-slate-700">Correct answer: {item.correctAnswer}</p>}</li>)}</ul>{result.passed ? <p className="mt-4 text-sm font-semibold text-emerald-800">{result.timeCompleted ? "Your module is complete." : "The test is passed. Finish the time requirement to unlock the next training."}</p> : <button type="button" onClick={reset} className="mt-4 min-h-11 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white">Retry test</button>}</div> : <form onSubmit={submit} className="mt-5 space-y-4">{test.questions?.map((question, index) => {
        const locked = isLocked(question.id);
        return (
        <fieldset key={question.id} className={`rounded-2xl border p-4 sm:p-5 ${locked ? "border-amber-200 bg-amber-50/40" : "border-slate-200 bg-slate-50/70"}`}><legend className="sr-only">Question {index + 1}</legend><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-400">Question {index + 1} · {question.points} {question.points === 1 ? "point" : "points"}{locked && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700"><LockKeyhole size={10} /> Locked</span>}</p><h3 className="mt-2 text-base font-extrabold leading-6 text-slate-900"><TranslatableText text={question.question} /></h3>{question.questionType === "multiple_choice" && <div className="mt-3 grid gap-2">{(question.options || []).map((option) => <label key={option} className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 py-3 text-sm ${locked ? "cursor-not-allowed border-slate-200 bg-white/60 text-slate-500" : "cursor-pointer border-slate-200 bg-white text-slate-700 hover:border-blue-200"} ${answers[question.id] === option ? "border-blue-400 bg-blue-50 text-blue-800" : ""}`}><input type="radio" name={`q-${question.id}`} value={option} checked={answers[question.id] === option} disabled={locked} onChange={(event) => { const value = event.currentTarget.value; setAnswers((current) => ({ ...current, [question.id]: value })); }} className="h-4 w-4 accent-blue-700" />{option}</label>)}</div>}{question.questionType === "true_false" && <div className="mt-3 grid grid-cols-2 gap-3">{["True", "False"].map((option) => <button key={option} type="button" disabled={locked} aria-pressed={answers[question.id] === option} onClick={() => setAnswers((current) => ({ ...current, [question.id]: option }))} className={`min-h-12 rounded-xl border px-4 py-3 text-sm font-bold transition ${answers[question.id] === option ? "border-blue-600 bg-blue-50 text-blue-800" : "border-slate-200 bg-white text-slate-600 hover:border-blue-200"} ${locked ? "cursor-not-allowed opacity-60" : ""}`}>{option}</button>)}</div>}{question.questionType === "short_answer" && <label className="mt-3 block"><span className="sr-only">Answer</span><input type="text" value={answers[question.id] || ""} disabled={locked} onChange={(event) => { const value = event.currentTarget.value; setAnswers((current) => ({ ...current, [question.id]: value })); }} className={`min-h-12 w-full rounded-xl border bg-white px-3 py-3 text-sm ${locked ? "border-amber-200 text-slate-500" : "border-slate-200"}`} placeholder="Type your answer" autoComplete="off" /></label>}</fieldset>
        );
      })}<button type="submit" disabled={busy || test.questions?.length === 0} className="min-h-12 w-full rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-900/10 disabled:opacity-60 sm:w-auto">{busy ? "Checking answers..." : "Submit test"}</button></form>}
    </section>
  );
}

function CourseView({ slug }) {
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const courseRef = useRef(null);
  courseRef.current = course;
  const isAdmin = Boolean(getCurrentUser()?.role === "admin");

  // Guarantee that only ONE video plays at a time across the whole page. The video player
  // component already requests a pause on the others, but we add a DOM-level guarantee so that
  // whenever any <video> element starts playing, every other <video> is paused. This fixes the
  // bug where a second video could play on top of the first.
  useEffect(() => {
    const onPlay = (event) => {
      const target = event.target;
      if (!target || target.tagName !== "VIDEO") return;
      document.querySelectorAll("video").forEach((other) => {
        if (other !== target) {
          try { other.pause(); } catch { /* ignore */ }
        }
      });
    };
    document.addEventListener("play", onPlay, true);
    return () => document.removeEventListener("play", onPlay, true);
  }, []);

  const loadCourse = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const currentUser = getCurrentUser();
      if (!currentUser) throw new Error("Please sign in to continue.");
      const item = await getTrainingCourse(slug);
      setCourse(item);
    } catch (requestError) {
      setError(requestError.message || "Could not load this training.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadCourse();
    window.addEventListener("zd:content-change", loadCourse);
    return () => window.removeEventListener("zd:content-change", loadCourse);
  }, [loadCourse]);

  // Heartbeat: track time for the course and, when a resource is active, that resource so the
  // admin-set per-resource required time is satisfied before the next resource unlocks.
  useEffect(() => {
    if (!course?.slug) return undefined;
    let checkpoint = Date.now();
    let busy = false;
    let active = true;

    const flush = async (allowHidden = false) => {
      if (busy) return;
      if (!allowHidden && document.visibilityState !== "visible") {
        checkpoint = Date.now();
        return;
      }
      const checkpointAtStart = checkpoint;
      const seconds = Math.min(120, Math.floor((Date.now() - checkpointAtStart) / 1000));
      if (seconds < 1) return;
      busy = true;
      try {
        const activeResource = courseRef.current?.activeResourceId ?? null;
        // Credit time to the section the active resource belongs to (if any), so section
        // progress and section-level required time are tracked correctly.
        let subsectionSlug = null;
        if (activeResource != null && courseRef.current?.sections) {
          for (const section of courseRef.current.sections) {
            if ((section.resources || []).some((resource) => resource.id === activeResource)) {
              subsectionSlug = section.slug;
              break;
            }
          }
        }
        const saved = await recordTime(course.slug, seconds, subsectionSlug, activeResource);
        if (active) {
          setCourse((current) => current ? {
            ...current,
            progressSeconds: saved.courseSeconds,
            timeCompleted: saved.timeCompleted,
            testPassed: saved.testPassed,
            isCompleted: saved.courseCompleted,
          } : current);
        }
        if (checkpoint === checkpointAtStart) checkpoint = checkpointAtStart + seconds * 1000;
      } catch {
        // Keep the local interval and retry on the next heartbeat.
      } finally {
        busy = false;
      }
    };

    const interval = window.setInterval(() => flush(false), 60000);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush(true);
      else checkpoint = Date.now();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [course?.slug]);

  const setActiveResource = (resourceId) => {
    setCourse((current) => current ? { ...current, activeResourceId: resourceId } : current);
  };

  // Track the most-visible resource so the heartbeat credits per-resource time (needed for
  // the admin-set required time that unlocks the next resource in sequence).
  useEffect(() => {
    if (!course?.slug) return undefined;
    const nodes = Array.from(document.querySelectorAll("[data-resource-id]"));
    if (!nodes.length) return undefined;
    const visible = new Map();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const id = Number(entry.target.getAttribute("data-resource-id"));
        if (entry.isIntersecting) visible.set(id, entry.intersectionRatio);
        else visible.delete(id);
      }
      let bestId = null;
      let bestRatio = 0;
      visible.forEach((ratio, id) => { if (ratio > bestRatio) { bestRatio = ratio; bestId = id; } });
      if (bestId !== null && bestId !== courseRef.current?.activeResourceId) {
        setActiveResource(bestId);
      }
    }, { threshold: [0.25, 0.5, 0.75] });
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [course?.slug, course?.sections, course?.subsections, course?.resources]);

  const onTestCompleted = (result) => {
    setCourse((current) => current ? {
      ...current,
      testPassed: result.testPassed,
      timeCompleted: result.timeCompleted,
      isCompleted: result.courseCompleted,
    } : current);
    window.dispatchEvent(new CustomEvent("zd:progress-change", { detail: result }));
  };

  if (loading) return <div className="mx-auto min-h-[55vh] max-w-5xl px-4 py-20 text-center text-sm font-semibold text-slate-500">Loading training...</div>;
  if (!course) return <section className="mx-auto max-w-4xl px-4 py-12"><div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800" role="alert">{error || "Training not found."}</div><Link href="/training" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm font-semibold text-slate-700"><ArrowLeft size={15} /> Back to training</Link></section>;

  const targetMinutes = Math.max(1, Number(course.estimatedMinutes || 1));
  const progressPercent = Math.min(100, Math.round((Number(course.progressSeconds || 0) / (targetMinutes * 60)) * 100));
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

      {sections.length > 0 && <section className="mt-8 space-y-4" aria-label="Training sections">{sections.map((section) => <article key={section.id || section.slug} className="space-y-4"><SectionContent section={section} />{section.resources?.length > 0 && <ResourceSequence resources={section.resources} course={course} isAdmin={isAdmin} onActiveResourceChange={setActiveResource} />}</article>)}</section>}
      {!sections.length && course.overview && <section className="mt-8"><SectionContent section={{ title: "Module overview", content: course.overview, sectionType: "paragraph" }} /></section>}
      {moduleResources.length > 0 && <section className="mt-8"><div className="mb-4"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Ordered learning materials</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">{course.title} resources</h2></div><ResourceSequence resources={moduleResources} course={course} isAdmin={isAdmin} onActiveResourceChange={setActiveResource} /></section>}

      <TrainingTest key={`${course.slug}-${course.test?.id || "none"}`} course={course} onCompleted={onTestCompleted} />

      {course.finalTest && (
        <section className="mt-9 rounded-2xl border border-white/80 bg-white/85 p-5 shadow-xl shadow-blue-950/5 backdrop-blur sm:p-7">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-700">Capstone · after all modules</p>
          <TestRunner test={course.finalTest} courseSlug={course.slug} />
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
