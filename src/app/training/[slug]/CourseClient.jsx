"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Clock3, Download, ExternalLink, FileText, Image as ImageIcon, LockKeyhole, Maximize2, PlayCircle, X } from "lucide-react";
import { VideoPlayer } from "vidflowx";
import "vidflowx/styles.css";
import AuthGuard from "@/components/AuthGuard";
import { getCurrentUser } from "@/lib/auth";
import { getTrainingCourse, startTrainingTest, submitTrainingTest } from "@/lib/content";
import { recordTime } from "@/lib/progress";
import { CourseIcon } from "@/lib/icons";

function formatMinutes(seconds) {
  const minutes = Number(seconds || 0) / 60;
  if (minutes === 0) return "0";
  if (minutes < 1) return minutes.toFixed(1);
  return Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(1);
}

function nextLearningResourceId(course) {
  const sections = course?.sections || course?.subsections || [];
  const ordered = [
    ...sections.flatMap((section) => section.resources || []),
    ...(course?.resources || []),
  ];
  const next = ordered.find((resource) =>
    ["pdf", "video"].includes(resource.type) && resource.isUnlocked !== false && !resource.isCompleted,
  );
  return next?.id || null;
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

function VideoResource({ resource }) {
  const playerRef = useRef(null);
  const [volume, setVolume] = useState(1);
  const [error, setError] = useState("");
  const url = safeUrl(resource.url);

  if (!url) return <div className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">This video URL is invalid or unavailable.</div>;

  const syncVolume = () => {
    const video = playerRef.current?.getVideoElement?.();
    if (video && Number.isFinite(video.volume)) setVolume(video.volume);
  };

  return (
    <article data-learning-resource="true" data-resource-id={resource.id} className="overflow-hidden rounded-2xl border border-white/80 bg-white/80 shadow-lg shadow-blue-950/5 backdrop-blur">
      <div className="flex items-center gap-2 px-4 pt-4 text-xs font-bold uppercase tracking-[0.16em] text-blue-700"><PlayCircle size={15} /> Video lesson</div>
      <div className="mt-3 aspect-video w-full overflow-hidden bg-slate-950">
        <VideoPlayer
          ref={playerRef}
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
          onVolumeChange={syncVolume}
        />
      </div>
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0"><h3 className="truncate text-sm font-extrabold text-slate-900">{resource.title}</h3>{resource.durationMinutes && <p className="mt-1 text-xs text-slate-500">{resource.durationMinutes} min</p>}</div>
        <label className="flex min-h-11 w-full items-center gap-3 rounded-xl bg-slate-50 px-3 text-xs font-semibold text-slate-600 sm:w-52" aria-label="Video volume">
          <span>Volume</span><input type="range" min="0" max="1" step="0.05" value={volume} onChange={(event) => { const nextVolume = Number(event.currentTarget.value); setVolume(nextVolume); playerRef.current?.setVolume?.(nextVolume); }} className="h-6 min-w-0 flex-1 accent-blue-700" />
        </label>
      </div>
      {error && <p className="px-4 pb-4 text-sm text-amber-700" role="status">{error}</p>}
    </article>
  );
}

function PdfResource({ resource }) {
  const url = safeUrl(resource.url);
  return (
    <article data-learning-resource="true" data-resource-id={resource.id} className="overflow-hidden rounded-2xl border border-white/80 bg-white/80 shadow-lg shadow-blue-950/5 backdrop-blur">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex min-w-0 items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700"><FileText size={21} /></span><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-700">PDF resource</p><h3 className="mt-1 truncate font-bold text-slate-900">{resource.title}</h3></div></div>
        {url && <div className="flex flex-wrap gap-2"><a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-bold text-white"><ExternalLink size={14} /> Open in new tab</a><a href={url} download className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-700"><Download size={14} /> Download</a></div>}
      </div>
      {url && <details className="border-t border-slate-100"><summary className="min-h-11 cursor-pointer px-5 py-3 text-xs font-semibold text-slate-500">Preview document</summary><iframe src={url} title={resource.title} className="h-[min(70vh,620px)] w-full border-t border-slate-100 bg-white" loading="lazy" /></details>}
    </article>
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

function ResourceSequence({ resources = [], label = "Training" }) {
  if (!resources.length) return <div className="rounded-2xl border border-dashed border-slate-200 bg-white/55 p-5 text-sm text-slate-500">No videos, documents, or images have been added to this section yet.</div>;
  return <div className="space-y-4">{resources.map((resource) => {
    if (["pdf", "video"].includes(resource.type) && resource.isUnlocked === false) {
      return <article key={resource.id} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-100/80 p-4 text-slate-600" aria-label={`${resource.title} locked`}><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-slate-500"><LockKeyhole size={17} /></span><div><p className="font-bold text-slate-700">{resource.title}</p><p className="mt-1 text-xs leading-5">Locked in sequence. Complete the preceding PDF or video learning time to unlock this item.</p>{resource.requiredMinutes > 0 && <p className="mt-1 text-[11px] font-semibold text-slate-500">Required learning time: {resource.requiredMinutes} min</p>}</div></article>;
    }
    if (resource.type === "video") return <VideoResource key={resource.id} resource={resource} />;
    if (resource.type === "pdf") return <PdfResource key={resource.id} resource={resource} />;
    if (resource.type === "image") return <ImageResource key={resource.id} resource={resource} label={label} />;
    return null;
  })}</div>;
}

function SectionContent({ section }) {
  const type = section.sectionType || "paragraph";
  const text = String(section.content || "");
  if (type === "hero") return <div className="rounded-2xl bg-gradient-to-br from-blue-700 via-blue-600 to-cyan-500 p-6 text-white shadow-lg sm:p-8"><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-100">Featured lesson</p><h2 className="mt-2 bg-gradient-to-r from-white via-cyan-100 to-blue-100 bg-clip-text text-3xl font-black tracking-tight text-transparent sm:text-4xl">{section.title}</h2>{text && <p className="mt-4 whitespace-pre-line text-sm leading-7 text-blue-50 sm:text-base">{text}</p>}</div>;
  if (type === "heading") return <div className="border-l-4 border-cyan-400 pl-4"><h2 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">{section.title}</h2>{text && <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-600">{text}</p>}</div>;
  if (type === "callout") {
    const amber = section.calloutTone === "amber";
    return <aside className={`rounded-2xl border p-5 sm:p-6 ${amber ? "border-amber-200 bg-amber-50 text-amber-950" : "border-blue-200 bg-blue-50 text-blue-950"}`}><h2 className="text-lg font-extrabold">{section.title}</h2><p className="mt-2 whitespace-pre-line text-sm leading-7">{text}</p></aside>;
  }
  if (type === "list") {
    const items = text.split(/\r?\n/).map((item) => item.trim().replace(/^(?:[-*•]|\d+\.)\s*/, "")).filter(Boolean);
    return <div className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-md shadow-blue-950/5 backdrop-blur sm:p-6"><h2 className="text-xl font-black text-slate-950">{section.title}</h2><ul className="mt-4 space-y-3">{items.map((item, index) => <li key={`${index}-${item}`} className="flex gap-3 text-sm leading-6 text-slate-700"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500" /><span>{item}</span></li>)}</ul></div>;
  }
  return <div className="rounded-2xl border border-white/80 bg-white/80 p-5 shadow-md shadow-blue-950/5 backdrop-blur sm:p-6"><h2 className="text-xl font-black text-slate-950">{section.title}</h2><p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-600">{text}</p></div>;
}

function TrainingTest({ course, onCompleted }) {
  const test = course.test;
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!test) return null;

  const activeTest = attempt?.test || test;
  const questions = activeTest.questions || [];
  const remaining = result?.attemptsRemaining ?? attempt?.test?.attemptsRemaining ?? test.attemptsRemaining;
  const attemptLimitReached = test.maxAttempts !== null && test.maxAttempts !== undefined && Number(remaining) <= 0 && !test.hasInProgressAttempt;

  async function startAttempt() {
    setStarting(true);
    setError("");
    try {
      const started = await startTrainingTest(course.slug);
      setAttempt(started);
      setAnswers({});
      setResult(null);
    } catch (requestError) {
      setError(requestError.message || "Could not start the test.");
    } finally {
      setStarting(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await submitTrainingTest(course.slug, attempt?.attemptId, answers);
      setResult(response.result);
      setAttempt(null);
      onCompleted(response.result);
    } catch (requestError) {
      setError(requestError.message || "Could not submit the test.");
    } finally {
      setBusy(false);
    }
  }

  function prepareRetry() {
    setAnswers({});
    setResult(null);
    setAttempt(null);
    setError("");
  }

  return (
    <section className="mt-9 rounded-2xl border border-white/80 bg-white/85 p-5 shadow-xl shadow-blue-950/5 backdrop-blur sm:p-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Knowledge check</p>
          <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">{test.title}</h2>
          {test.description && <p className="mt-2 max-w-3xl whitespace-pre-line text-sm leading-6 text-slate-600">{test.description}</p>}
          {test.maxAttempts && <p className="mt-2 text-xs font-semibold text-slate-500">Attempt limit: {test.maxAttempts} · {remaining ?? 0} remaining</p>}
        </div>
        <span className="shrink-0 rounded-full bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">Pass mark {test.passPercentage}%</span>
      </div>
      {course.testPassed && !result && <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-700"><CheckCircle2 size={17} /> You have passed this test.</p>}
      {error && <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</div>}
      {!test.questions?.length && <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">This published test has no questions yet. Please contact an administrator before continuing.</p>}

      {result ? (
        <div className={`mt-5 rounded-2xl border p-5 ${result.passed ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`} role="status">
          <div className="flex flex-wrap items-center gap-3">
            <span className={`text-lg font-black ${result.passed ? "text-emerald-800" : "text-amber-900"}`}>{result.passed ? "Passed" : "Not quite"}</span>
            <span className="rounded-full bg-white/80 px-3 py-1.5 text-sm font-extrabold text-slate-800">Score {result.score}%</span>
            <span className="text-xs font-semibold text-slate-600">Required {result.passPercentage}%</span>
            {result.attemptNumber && <span className="text-xs font-semibold text-slate-500">Attempt {result.attemptNumber}</span>}
          </div>
          <ul className="mt-4 space-y-3">{result.questions.map((item) => <li key={item.id} className="rounded-xl bg-white/75 p-3 text-sm"><p className="font-bold text-slate-800">{item.question}</p><p className={`mt-1 ${item.isCorrect ? "text-emerald-700" : "text-rose-700"}`}>{item.isCorrect ? "Correct" : `Your answer: ${item.answer}`}</p>{!item.isCorrect && item.correctAnswer && <p className="mt-1 text-sm font-semibold text-slate-700">Correct answer: {item.correctAnswer}</p>}</li>)}</ul>
          {result.passed
            ? <p className="mt-4 text-sm font-semibold text-emerald-800">{result.courseCompleted ? "Your module is complete." : "The test is passed. Finish the time and ordered resource requirements to unlock the next training."}</p>
            : (result.attemptsRemaining === null || result.attemptsRemaining > 0) && <button type="button" onClick={prepareRetry} className="mt-4 min-h-11 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white">Prepare another attempt</button>}
          {!result.passed && result.attemptsRemaining === 0 && <p className="mt-4 text-sm font-semibold text-amber-900">No attempts remain. Contact an administrator if you need another attempt.</p>}
        </div>
      ) : attempt ? (
        <form onSubmit={submit} className="mt-5 space-y-4">
          {questions.map((question, index) => <fieldset key={question.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5"><legend className="sr-only">Question {index + 1}</legend><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Question {index + 1} · {question.points} {question.points === 1 ? "point" : "points"}</p><h3 className="mt-2 text-base font-extrabold leading-6 text-slate-900">{question.question}</h3>{question.questionType === "multiple_choice" && <div className="mt-3 grid gap-2">{(question.options || []).map((option) => <label key={option} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-700 hover:border-blue-200"><input type="radio" name={`q-${question.id}`} value={option} checked={answers[question.id] === option} onChange={(event) => { const value = event.currentTarget.value; setAnswers((current) => ({ ...current, [question.id]: value })); }} className="h-4 w-4 accent-blue-700" />{option}</label>)}</div>}{question.questionType === "true_false" && <div className="mt-3 grid grid-cols-2 gap-3">{["True", "False"].map((option) => <button key={option} type="button" aria-pressed={answers[question.id] === option} onClick={() => setAnswers((current) => ({ ...current, [question.id]: option }))} className={`min-h-12 rounded-xl border px-4 py-3 text-sm font-bold transition ${answers[question.id] === option ? "border-blue-600 bg-blue-50 text-blue-800" : "border-slate-200 bg-white text-slate-600 hover:border-blue-200"}`}>{option}</button>)}</div>}{question.questionType === "short_answer" && <label className="mt-3 block"><span className="sr-only">Answer</span><input type="text" value={answers[question.id] || ""} onChange={(event) => { const value = event.currentTarget.value; setAnswers((current) => ({ ...current, [question.id]: value })); }} className="min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm" placeholder="Type your answer" autoComplete="off" /></label>}</fieldset>)}
          <button type="submit" disabled={busy || questions.length === 0} className="min-h-12 w-full rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-900/10 disabled:opacity-60 sm:w-auto">{busy ? "Checking answers…" : "Submit test"}</button>
        </form>
      ) : (
        <div className="mt-5 rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:p-5">
          <p className="text-sm leading-6 text-slate-700">Starting an attempt records the attempt number and the published question set. Your answers and score are checked and saved by the server.</p>
          <button type="button" onClick={startAttempt} disabled={starting || attemptLimitReached || !test.questions?.length} className="mt-4 min-h-11 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{starting ? "Starting…" : attemptLimitReached ? "Attempt limit reached" : test.hasInProgressAttempt ? "Resume test" : "Start test"}</button>
          {attemptLimitReached && <p className="mt-3 text-xs font-semibold text-amber-800">Contact an administrator if you need another attempt.</p>}
        </div>
      )}
    </section>
  );
}

function CourseView({ slug }) {
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const activeResourceIdRef = useRef(null);
  const [activeResourceId, setActiveResourceId] = useState(null);

  useEffect(() => {
    activeResourceIdRef.current = activeResourceId;
  }, [activeResourceId]);

  useEffect(() => {
    setActiveResourceId(nextLearningResourceId(course));
  }, [course]);

  const loadCourse = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const currentUser = getCurrentUser();
      const item = await getTrainingCourse(slug);
      if (!currentUser) throw new Error("Please sign in to continue.");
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
      const resourceId = activeResourceIdRef.current;
      try {
        const saved = await recordTime(course.slug, seconds, null, resourceId);
        if (active) {
          setCourse((current) => {
            if (!current) return current;
            const updateResources = (resources = []) => resources.map((resource) => resource.id === saved.resourceId
              ? { ...resource, progressSeconds: saved.resourceSeconds, isCompleted: saved.resourceCompleted }
              : resource);
            const sections = (current.sections || current.subsections || []).map((section) => ({
              ...section,
              resources: updateResources(section.resources),
            }));
            return {
              ...current,
              progressSeconds: saved.courseSeconds,
              timeCompleted: saved.timeCompleted,
              testPassed: saved.testPassed,
              isCompleted: saved.courseCompleted,
              sections,
              subsections: sections,
              resources: updateResources(current.resources),
            };
          });
          if (saved.resourceCompleted) {
            getTrainingCourse(course.slug).then((fresh) => { if (active) setCourse(fresh); }).catch(() => {});
          }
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

  const onTestCompleted = (result) => {
    setCourse((current) => current ? {
      ...current,
      testPassed: result.testPassed,
      timeCompleted: result.timeCompleted,
      isCompleted: result.courseCompleted,
      test: current.test ? {
        ...current.test,
        attemptsUsed: result.attemptsUsed,
        attemptsRemaining: result.attemptsRemaining,
        hasInProgressAttempt: false,
      } : current.test,
    } : current);
    window.dispatchEvent(new CustomEvent("zd:progress-change", { detail: result }));
  };

  if (loading) return <div className="mx-auto min-h-[55vh] max-w-5xl px-4 py-20 text-center text-sm font-semibold text-slate-500">Loading training…</div>;
  if (!course) return <section className="mx-auto max-w-4xl px-4 py-12"><div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800" role="alert">{error || "Training not found."}</div><Link href="/training" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm font-semibold text-slate-700"><ArrowLeft size={15} /> Back to training</Link></section>;

  const targetMinutes = Math.max(1, Number(course.estimatedMinutes || 1));
  const progressPercent = Math.min(100, Math.round((Number(course.progressSeconds || 0) / (targetMinutes * 60)) * 100));
  const sections = course.sections || course.subsections || [];

  return (
    <section className="mx-auto max-w-6xl px-4 py-9 sm:px-6 lg:px-8 lg:py-12">
      <Link href="/training" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-blue-200 hover:text-blue-700"><ArrowLeft size={15} /> All training</Link>
      <header className="animate-fade-up relative mt-4 overflow-hidden rounded-2xl border border-white/80 bg-white/80 p-5 shadow-xl shadow-blue-950/5 backdrop-blur sm:p-8">
        <div className="absolute -right-20 -top-28 h-72 w-72 rounded-full bg-cyan-100/60 blur-3xl" />
        <div className="relative grid gap-6 md:grid-cols-[1fr_230px] md:items-start">
          <div className="flex min-w-0 items-start gap-4"><span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-50 to-cyan-100 text-blue-700 sm:h-16 sm:w-16"><CourseIcon name={course.icon} className="h-8 w-8" /></span><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[0.17em] text-blue-700">Training module</p><h1 className="mt-1 break-words text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">{course.title}</h1><p className="mt-3 bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-600 bg-clip-text text-2xl font-black leading-tight text-transparent sm:text-3xl">{course.heroHeading || course.title}</p><p className="mt-3 max-w-3xl whitespace-pre-line text-sm font-semibold leading-7 text-slate-700 sm:text-base">{course.heroDescription || ""}</p>{course.overview && <p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-7 text-slate-600">{course.overview}</p>}</div></div>
          <div className="rounded-2xl border border-blue-100 bg-blue-50/80 p-4 sm:p-5"><div className="flex items-center justify-between gap-2"><p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-700"><Clock3 size={14} /> Time spent</p>{course.isCompleted ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800"><CheckCircle2 size={13} /> Complete</span> : <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600">In progress</span>}</div><p className="mt-2 text-xl font-black text-slate-900">{formatMinutes(course.progressSeconds)} <span className="text-sm font-semibold text-slate-500">/ {targetMinutes} min</span></p><div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white"><div className={`h-full rounded-full transition-all duration-700 ${course.timeCompleted ? "bg-emerald-500" : "bg-gradient-to-r from-blue-700 to-cyan-500"}`} style={{ width: `${progressPercent}%` }} /></div><p className="mt-2 text-xs leading-5 text-slate-500">{course.testRequired ? (course.testPassed ? "Test passed · " : "Pass the test and ") : ""}{course.timeCompleted ? "Time requirement met" : "Time is saved while this page is open"}</p></div>
        </div>
      </header>

      <aside className="mt-4 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs leading-5 text-blue-900" aria-label="Learning activity notice">
        Learning activity is recorded to save your progress: time credited on this training and its ordered PDFs/videos, plus test attempts and results. Authorized administrators can review these records for training support.
      </aside>
      {error && <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm font-medium text-amber-800" role="status">{error}</div>}
      {sections.length > 0 && <section className="mt-8 space-y-4" aria-label="Training sections">{sections.map((section) => <article key={section.id || section.slug} className="space-y-4"><SectionContent section={section} />{section.resources?.length > 0 && <ResourceSequence resources={section.resources} label={section.title} />}</article>)}</section>}
      {!sections.length && course.overview && <section className="mt-8"><SectionContent section={{ title: "Module overview", content: course.overview, sectionType: "paragraph" }} /></section>}
      {course.resources?.length > 0 && <section className="mt-8"><div className="mb-4"><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Ordered learning materials</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">{course.title} resources</h2></div><ResourceSequence resources={course.resources} label={course.title} /></section>}
      <TrainingTest key={`${course.slug}-${course.test?.id || "none"}`} course={course} onCompleted={onTestCompleted} />
      {course.isCompleted && <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm font-semibold text-emerald-800 sm:flex-row sm:items-center"><CheckCircle2 size={19} /> Training complete: both the required time and assessment are passed.{" "}<Link href="/training" className="inline-flex min-h-11 items-center rounded-xl bg-white px-4 py-2.5 font-bold text-emerald-800 sm:ml-auto">Continue to your learning path</Link></div>}
      <div className="mt-8 flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-r from-blue-800 to-cyan-600 p-5 text-white sm:flex-row sm:items-center sm:p-6"><div><p className="text-lg font-extrabold">Ready for the next step?</p><p className="mt-1 text-sm text-blue-50">Your course time is saved to your account automatically.</p></div><div className="flex flex-wrap gap-2"><Link href="/training" className="min-h-11 rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/20">Training overview</Link><Link href="/apply" className="min-h-11 rounded-xl bg-white px-4 py-3 text-sm font-bold text-blue-800 transition hover:bg-blue-50">Apply for a role</Link></div></div>
    </section>
  );
}

export default function CourseClient({ slug }) {
  return <AuthGuard><CourseView slug={slug} /></AuthGuard>;
}
