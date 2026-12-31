"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Clock3, FileText, Image as ImageIcon, LockKeyhole, Maximize2, PlayCircle, ShieldCheck, X } from "lucide-react";
import AuthGuard from "@/components/AuthGuard";
import DocumentReaderCard from "@/components/DocumentReaderCard";
import { getCurrentUser } from "@/lib/auth";
import { getTrainingCourse, getTrainingTest, getTrainingTestById, submitTrainingTest, submitTrainingTestById, createSubmissionReference, getTrainingSubmission, startTrainingAttempt } from "@/lib/content";
import { answerMap, applyTrainingHeartbeat, needsTrainingRefresh, normalizeCourse, normalizeTest } from "@/lib/training-state.mjs";
import { recordTime, getVideoPlayback, saveVideoPosition } from "@/lib/progress";
import { samplePlayback, mergePlaybackIntervals } from "@/lib/video-playback.mjs";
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

// Native, lazily mounted media. One top-layer reader prevents competing
// playback; capture-phase events also pause any other mounted native player.
function VideoResource({ resource, isAdmin = false }) {
  const [open, setOpen] = useState(false);
  const [src, setSrc] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const dialog = useRef(null);
  const video = useRef(null);
  const opener = useRef(null);
  const owner = useRef(null);
  const epoch = useRef(0);
  const lastPosition = useRef(null);
  const resumePosition = useRef(null);
  const locked = !isAdmin && resource.isUnlocked === false;
  const required = Math.max(0, Number(resource.requiredMinutes || 0) * 60);
  const recorded = Math.max(0, Number(resource.progressSeconds || 0));
  const pauseOthers = (current) => document.querySelectorAll("video").forEach((element) => { if (element !== current && !element.paused) element.pause(); });
  const breakPlayback = (element) => { if (element) element.dataset.playbackEpoch = String(++epoch.current); };

  const persist = useCallback((element) => {
    if (isAdmin || !element || !Number.isFinite(element.currentTime) || element.readyState < 1 || getCurrentUser()?.id !== owner.current) return;
    const position = Math.round(element.currentTime * 1000);
    if (lastPosition.current === position) return;
    lastPosition.current = position;
    resumePosition.current = position;
    saveVideoPosition(resource.id, position).catch(() => { lastPosition.current = null; });
  }, [isAdmin, resource.id]);

  const close = useCallback(() => {
    const element = video.current;
    if (element) { persist(element); element.pause(); }
    setOpen(false);
    window.requestAnimationFrame(() => opener.current?.focus());
  }, [persist]);

  useEffect(() => {
    if (!open || locked) return undefined;
    let alive = true;
    owner.current = getCurrentUser()?.id;
    lastPosition.current = null;
    setError(""); setLoading(true); setSrc("");
    const modal = dialog.current;
    if (modal && !modal.open) modal.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    pauseOthers(null);
    const load = resource.playbackTicketRequired ? getVideoPlayback(resource.id) : Promise.resolve(safeUrl(resource.url));
    Promise.resolve(load).then((url) => {
      if (!alive) return;
      if (!url) throw new Error("This video has no playable source.");
      setSrc(url);
    }).catch((cause) => { if (alive) setError(cause.message || "Could not open this video."); })
      .finally(() => { if (alive) setLoading(false); });
    const pauseHidden = () => {
      if (document.visibilityState !== "visible") {
        if (video.current) { persist(video.current); video.current.pause(); breakPlayback(video.current); }
      }
    };
    const pageHide = () => { if (video.current) { persist(video.current); video.current.pause(); } };
    document.addEventListener("visibilitychange", pauseHidden);
    window.addEventListener("pagehide", pageHide);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", pauseHidden);
      window.removeEventListener("pagehide", pageHide);
      if (video.current) { persist(video.current); video.current.pause(); video.current.removeAttribute("src"); video.current.load(); video.current = null; }
      if (modal?.open) modal.close();
      document.body.style.overflow = overflow;
    };
  }, [open, locked, resource.id, resource.url, resource.playbackTicketRequired, persist]);

  useEffect(() => { if (locked) setOpen(false); }, [locked]);

  const resume = (event) => {
    const element = event.currentTarget;
    const position = Number(resumePosition.current ?? resource.videoPositionMs ?? 0) / 1000;
    if (Number.isFinite(element.duration) && position > 0 && position < element.duration - 0.5) element.currentTime = position;
    breakPlayback(element);
  };

  return <>
    <article className="zd-document-card rounded-2xl border p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-300"><PlayCircle size={23} /></span>
        <div className="min-w-0 flex-1"><p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Video lesson</p><h3 className="mt-1 break-words font-bold text-slate-900 dark:text-white">{resource.title}</h3><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{resource.durationMinutes ? resource.durationMinutes + " min video · " : ""}{required ? formatMinutes(recorded) + " / " + formatMinutes(required) + " min watched" : "Reference material"}{resource.isCompleted && required > 0 ? " · Completed" : ""}</p></div>
        <button ref={opener} type="button" disabled={locked} onClick={() => setOpen(true)} aria-label={"Open " + resource.title} className="min-h-11 w-full rounded-xl bg-blue-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50 sm:w-auto">Play video</button>
      </div>
      {required > 0 && <div className="mt-3 h-2 rounded-full bg-slate-100 dark:bg-slate-700" role="progressbar" aria-label={resource.title + " watched progress"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.floor(recorded / required * 100))}><div className="h-full rounded-full bg-blue-700 dark:bg-blue-400" style={{ width: Math.min(100, recorded / required * 100) + "%" }} /></div>}
    </article>
    {open && !locked && <dialog ref={dialog} data-video-reader-id={resource.id} onCancel={(event) => { event.preventDefault(); close(); }} className="zd-reader-dialog fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-slate-950/90 p-2 sm:p-5" aria-label={"Watching " + resource.title}>
      <div className="mx-auto max-w-5xl overflow-hidden rounded-2xl bg-white dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-700"><h2 className="min-w-0 break-words font-bold text-slate-900 dark:text-white">{resource.title}</h2><button autoFocus type="button" onClick={close} aria-label="Close video reader" className="min-h-11 shrink-0 rounded-xl border border-slate-200 px-4 text-sm font-bold dark:border-slate-700">Close</button></div>
        {loading && <p role="status" className="p-5 text-sm">Opening video…</p>}
        {error && <p role="alert" className="p-5 text-sm text-rose-700 dark:text-rose-300">{error} Close and reopen to retry.</p>}
        {src && <video key={src} ref={(element) => { if (element) video.current = element; }} data-playback-epoch="0" src={src} controls playsInline preload="metadata" className="aspect-video w-full bg-black" onLoadedMetadata={resume} onPlay={(event) => pauseOthers(event.currentTarget)} onPlaying={(event) => { pauseOthers(event.currentTarget); setBuffering(false); breakPlayback(event.currentTarget); }} onWaiting={(event) => { setBuffering(true); breakPlayback(event.currentTarget); }} onSeeking={(event) => breakPlayback(event.currentTarget)} onRateChange={(event) => breakPlayback(event.currentTarget)} onPause={(event) => { breakPlayback(event.currentTarget); persist(event.currentTarget); }} onEnded={(event) => { breakPlayback(event.currentTarget); persist(event.currentTarget); }} onError={() => setError("The video cannot be played. Check the source, connection or supported format.")} />}
        {buffering && !error && <p className="p-3 text-xs" role="status">Buffering…</p>}
        <p className="p-4 text-sm text-slate-600 dark:text-slate-300">Continuous normal-speed playback earns learning time. Paused, buffering, seeking and hidden-tab time do not qualify. Previously credited intervals are not counted again.</p>
      </div>
    </dialog>}
  </>;
}

function PdfResource(props) { return <DocumentReaderCard {...props} />; }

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

function decodeSelections(value) { try { const items = JSON.parse(value); return Array.isArray(items) ? items : []; } catch { return []; } }

function TestRunner({ test, courseSlug, compact = false, onCompleted, alreadyPassed = false }) {
  const [currentTest, setCurrentTest] = useState(() => normalizeTest(test));
  const [assessmentLanguage,setAssessmentLanguage] = useState("original");
  const [answers, setAnswers] = useState({});
  const [lockedAnswers, setLockedAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const submitting = useRef(false);
  const [pending, setPending] = useState(null);
  const [clock, setClock] = useState(0);
  const attemptEpoch = useRef(0);
  const ownerKey = () => { const user = getCurrentUser(); return JSON.stringify([user?.id, user?.role, user?.selectedRoleId]); };
  const owner = ownerKey();
  const storageKey = "zd-assessment:" + encodeURIComponent(owner) + ":" + courseSlug + ":" + (test?.id || "module");
  const signature = (value) => JSON.stringify([value?.passPercentage, value?.answerLockMode, (value?.questions || []).map((question) => [question.id, question.question, question.questionType, question.options, question.points])]);
  const readDraft = () => { try { return JSON.parse(window.sessionStorage.getItem(storageKey) || "null"); } catch { return null; } };
  const writeDraft = (value) => { try { if (value) window.sessionStorage.setItem(storageKey, JSON.stringify(value)); else window.sessionStorage.removeItem(storageKey); } catch {} };

  useEffect(() => {
    let active = true;
    attemptEpoch.current += 1;
    submitting.current = false;
    setBusy(false);
    setPending(null);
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
      if (!active || ownerKey() !== owner) return;
      const loaded = normalizeTest(data);
      if (!loaded) throw new Error("The test could not be loaded. Please reload it.");
      setCurrentTest(loaded);
      setLockedAnswers(loaded.lockedAnswers);
      const draft = readDraft();
      const latest = loaded.lastResult || null;
      if (draft?.reference && latest?.submissionId === draft.reference) {
        writeDraft(null);
        setAnswers({ ...loaded.lockedAnswers });
        setResult(latest);
      } else if (draft?.reference && /^[0-9a-f-]{36}$/i.test(draft.reference)) {
        // A possibly committed attempt must be reconciled before a new one starts.
        setPending(draft);
        setAnswers({ ...answerMap(draft.answers), ...loaded.lockedAnswers });
        setResult(null);
      } else if (draft?.signature === signature(loaded) && Number(draft.baseAttempt || 0) === Number(loaded.attemptsUsed || 0)) {
        setAnswers({ ...answerMap(draft.answers), ...loaded.lockedAnswers });
        setResult(null);
      } else {
        writeDraft(null);
        setAnswers({ ...loaded.lockedAnswers });
        setResult(latest);
      }
    }).catch((requestError) => {
      if (!active) return;
      setError(requestError.message || "Could not load your test and saved answers.");
      setLoadError(true);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; attemptEpoch.current += 1; };
    // Counters refreshed by the page heartbeat must not reset an in-progress answer form.
  }, [test?.id, test?.isAvailable, courseSlug, reload, owner]);

  const questions = currentTest?.questions || [];
  const approvedLanguages = Object.keys(currentTest?.translations || {}).filter(lang=>lang==="en"||lang==="ur");
  const translation = currentTest?.translations?.[assessmentLanguage] || null;
  const rtl = Boolean(translation && assessmentLanguage==="ur");
  const optionLabel = (question, option, index) => translation?.questions?.[question.id]?.options?.[index] || option;
  const deadline = currentTest?.deadlineAt ? Date.parse(currentTest.deadlineAt) : 0;
  const timed = Number(currentTest?.durationMinutes)>0;
  const remaining = deadline ? Math.max(0,Math.ceil((deadline-(clock||Date.now()))/1000)) : 0;
  const timerReady = !timed || (deadline>0&&remaining>0);
  useEffect(()=>{if(!deadline)return;setClock(Date.now());const interval=window.setInterval(()=>setClock(Date.now()),1000);return()=>window.clearInterval(interval);},[deadline]);
  async function beginTimedAttempt(){
    if(submitting.current||!currentTest?.id)return;
    const epoch=attemptEpoch.current;submitting.current=true;setBusy(true);setError("");
    try { const loaded=normalizeTest(await startTrainingAttempt(currentTest.id)); if(attemptEpoch.current===epoch&&ownerKey()===owner){if(!loaded?.deadlineAt)throw new Error("The server did not confirm the timed attempt.");setCurrentTest(loaded);setLockedAnswers(loaded.lockedAnswers);setResult(null);setClock(Date.now());} }catch(cause){if(attemptEpoch.current===epoch&&ownerKey()===owner)setError(cause.message||"Could not start the timed attempt.");}finally{if(attemptEpoch.current===epoch&&ownerKey()===owner){submitting.current=false;setBusy(false);}}
  }
  const locked = (id) => Object.prototype.hasOwnProperty.call(lockedAnswers, String(id));
  const allLocked = questions.length > 0 && questions.every((question) => locked(question.id));
  const attemptsRemain = currentTest?.attemptsRemaining == null || currentTest.attemptsRemaining > 0;
  const canSubmit = !loading && !loadError && currentTest?.isAvailable !== false
    && currentTest?.canSubmit !== false && !currentTest?.configurationError && questions.length > 0 && attemptsRemain;
  const canStartTimed = !loading && !loadError && currentTest?.isAvailable !== false && currentTest?.canSubmit !== false && !currentTest?.configurationError && attemptsRemain;
  const canRetry = (canSubmit || (timed && canStartTimed)) && !allLocked && !pending && result?.status !== "pending_review";

  useEffect(() => {
    if (loading || loadError || result || pending || !currentTest || currentTest.isAvailable === false) return;
    if (Object.keys(answers).length) writeDraft({ signature: signature(currentTest), baseAttempt: currentTest.attemptsUsed || 0, answers });
  }, [answers, loading, loadError, result, pending, currentTest]);

  function acceptResult(saved) {
    if (!saved || (typeof saved.passed !== "boolean" && saved.status!=="pending_review")) throw new Error("The result could not be confirmed.");
    writeDraft(null);
    setPending(null);
    const frozen = answerMap(saved.lockedAnswers);
    setLockedAnswers(frozen);
    setCurrentTest((current) => ({ ...current, attemptsUsed: saved.attemptsUsed, attemptsRemaining: saved.attemptsRemaining,
      deadlineAt: null, canSubmit: saved.status!=="pending_review" && saved.canSubmit!==false && (saved.attemptsRemaining == null || saved.attemptsRemaining > 0) }));
    setResult(saved);
    setError("");
    onCompleted?.(saved);
  }

  async function checkSavedAttempt() {
    if (!pending || submitting.current) return;
    submitting.current = true; setBusy(true);
    const epoch = attemptEpoch.current;
    try {
      const saved = await getTrainingSubmission(currentTest.id, pending.reference);
      if (ownerKey() !== owner || attemptEpoch.current !== epoch) return;
      if (saved) acceptResult(saved);
      else setError("No saved result is visible yet. Check again or deliberately resend the same submission reference and answers.");
    } catch (cause) {
      if (ownerKey() === owner && attemptEpoch.current === epoch) setError(cause.message || "The saved result could not be checked.");
    } finally { if (attemptEpoch.current === epoch && ownerKey() === owner) { submitting.current = false; setBusy(false); } }
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting.current || !canSubmit || (!timerReady&&!pending)) return;
    if (pending && pending.signature !== signature(currentTest)) {
      setError("The test configuration changed. Check the existing submission reference; do not resend different answers.");
      return;
    }
    const submitted = pending ? pending.answers : answers;
    if (questions.some((question) => !String(submitted[question.id] ?? "").trim() || (question.questionType==="multiple_select" && !decodeSelections(submitted[question.id]).length))) {
      setError("Answer every question before submitting the test.");
      return;
    }
    if (!window.confirm(pending ? "Resend this exact submission reference and answers?" : "Submit these answers for final grading?")) return;
    const reference = pending?.reference || createSubmissionReference();
    const draft = { reference, answers: { ...submitted }, signature: signature(currentTest), baseAttempt: currentTest.attemptsUsed || 0 };
    submitting.current = true;
    setBusy(true);
    setPending(draft);
    writeDraft(draft);
    setError("");
    const epoch = attemptEpoch.current;
    const current = () => attemptEpoch.current === epoch && ownerKey() === owner;
    try {
      const response = currentTest.id
        ? await submitTrainingTestById(currentTest.id, submitted, reference)
        : await submitTrainingTest(courseSlug, submitted, reference);
      if (current()) acceptResult(response?.result);
    } catch (cause) {
      if (!current()) return;
      // Never send another POST automatically. Reconcile the exact UUID instead.
      if (currentTest.id && (!cause.status || cause.status >= 500 || [408, 409].includes(cause.status))) {
        try {
          const saved = await getTrainingSubmission(currentTest.id, reference);
          if (current() && saved) { acceptResult(saved); return; }
        } catch { /* retain the original reference and answers */ }
      }
      if (!current()) return;
      if (cause.status === 422) {
        setPending(null);
        writeDraft({ signature: signature(currentTest), baseAttempt: currentTest.attemptsUsed || 0, answers: submitted });
      }
      setError(cause.message || "Could not confirm the test submission. Your selected answers are still here.");
    } finally {
      if (current()) { submitting.current = false; setBusy(false); }
    }
  }

  function reset() {
    setAnswers({ ...lockedAnswers });
    setResult(null);
    setError("");
    writeDraft({ signature: signature(currentTest), baseAttempt: currentTest.attemptsUsed || 0, answers: { ...lockedAnswers } });
  }

  if (!currentTest) return null;
  const review = Array.isArray(result?.questions) ? result.questions.filter((item) => item && typeof item === "object") : [];
  const unavailable = currentTest.isAvailable === false;

  return (
    <section className={compact ? "" : "mt-9 rounded-2xl border border-white/80 bg-white/85 p-5 shadow-xl shadow-blue-950/5 backdrop-blur sm:p-7"} aria-label={currentTest.title}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Knowledge check</p>
          <h2 dir={rtl?"rtl":"auto"} className="mt-1 text-xl font-black tracking-tight text-slate-950">{translation?.title||currentTest.title}</h2>
          {(translation?.description||currentTest.description) && <p dir={rtl?"rtl":"auto"} className="mt-2 max-w-3xl whitespace-pre-line text-sm leading-6 text-slate-600">{translation?.description||currentTest.description}</p>}
          {approvedLanguages.length>0&&<label className="mt-3 flex flex-wrap items-center gap-2 text-sm font-semibold">Assessment language <select aria-label="Assessment language" className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-900" value={translation?assessmentLanguage:"original"} onChange={e=>setAssessmentLanguage(e.target.value)}><option value="original">Original</option>{approvedLanguages.includes("en")&&<option value="en">English</option>}{approvedLanguages.includes("ur")&&<option value="ur">اردو</option>}</select></label>}
        </div>
        <span className="shrink-0 rounded-full bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">Pass mark {currentTest.passPercentage}%</span>
      </div>
      {currentTest.maxAttempts && <p className="mt-3 text-xs font-semibold text-slate-600">Attempts used: {currentTest.attemptsUsed || 0} / {currentTest.maxAttempts}</p>}
      {alreadyPassed && !result && <p className="mt-3 text-sm font-semibold text-emerald-700">You have already passed this module test.</p>}
      {currentTest.answerLockMode === "lock" && <p className="mt-3 inline-flex items-center gap-2 rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-800"><LockKeyhole size={14} /> Your answers become permanent after your first submitted attempt. You may change them before that submission.</p>}
      {unavailable && <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600"><LockKeyhole size={16} className="mr-2 inline" /> Complete the required training available to you to open this test.</p>}
      {loading && <p className="mt-4 text-sm text-slate-500" role="status">Loading your test and saved answers...</p>}
      {(error || currentTest.configurationError) && <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error || currentTest.configurationError}{loadError && <button type="button" onClick={() => setReload((value) => value + 1)} className="ml-3 font-bold underline">Reload test</button>}</div>}
      {pending && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200"><p className="font-bold">Submission confirmation pending</p><p className="mt-1 break-all text-xs">{pending.reference}</p><p className="mt-2">Check the saved attempt before starting another. Your original answers and reference are retained in this tab.</p><button type="button" disabled={busy} onClick={checkSavedAttempt} className="mt-3 min-h-11 rounded-xl border border-amber-300 px-4 font-bold">Check saved attempt</button></div>}
      {!loading && !attemptsRemain && <p className="mt-3 text-sm font-semibold text-slate-600">You have used all the attempts allowed for this test. Your saved result remains available below.</p>}
      {!loading && !unavailable && timed && !result && !loadError && !currentTest.configurationError && <div className="mt-4 rounded-xl border border-blue-200 p-4 text-sm dark:border-slate-700">{timerReady ? <p role="status">Time remaining: {Math.floor(remaining/60)}:{String(remaining%60).padStart(2,"0")}</p> : <><p>{currentTest.timerExpired || deadline ? "The server deadline has expired. Start a new attempt if allowed." : "This assessment has a "+currentTest.durationMinutes+" minute time limit. Start when ready."}</p><button type="button" disabled={busy||!canStartTimed||Boolean(pending)} onClick={beginTimedAttempt} className="mt-3 min-h-11 rounded-xl bg-blue-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Start timed assessment</button></>}</div>}
      {!loading && result && (
        <div className={`mt-4 rounded-2xl border p-4 ${result.passed ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`} role="status">
          <div className="flex flex-wrap items-center gap-3">
            <span className={`text-base font-black ${result.passed ? "text-emerald-800" : "text-amber-900"}`}>{result.status==="pending_review" ? "Awaiting manual review" : result.passed ? "Passed" : "Not passed"}</span>
            {result.status==="pending_review" ? <span className="text-sm">Your answers are saved. Final marks and passing status will appear after administrator review.</span> : <><span className="rounded-full bg-white/80 px-3 py-1.5 text-sm font-extrabold text-slate-800">Score {result.score}%</span><span className="text-xs font-semibold text-slate-600">{result.earnedPoints} / {result.totalPoints} points · Required {result.passPercentage}%</span></>}
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-slate-600"><span>Attempt {result.attemptNumber ?? "—"}</span>{result.submittedAt && <span>· {new Date(result.submittedAt).toLocaleString()}</span>}{result.attemptsRemaining != null && <span>· {result.attemptsRemaining} attempts remaining</span>}</div>
          <ul className="mt-4 space-y-3">{review.map((item, index) => (
            <li key={`${item.id}-${index}`} className="rounded-xl bg-white/75 p-3 text-sm">
              <p className="font-bold text-slate-800">{typeof item.question === "string" ? item.question : "Question"}</p>
              <p className="mt-1 text-slate-600">Your answer: {typeof item.answer === "string" ? item.answer : "Unavailable"}</p>
              <p className={`mt-1 font-semibold ${item.isCorrect === true ? "text-emerald-700" : "text-rose-700"}`}>{item.isCorrect === true ? "Correct" : item.isCorrect === false ? "Incorrect" : "Result unavailable"}{Number.isFinite(item.points) ? ` · ${item.earnedPoints} / ${item.points} points` : ""}</p>
              {typeof item.correctAnswer === "string" && <p className="mt-1 text-slate-700">Correct answer: {item.correctAnswer}</p>}
              {item.explanation && <p className="mt-1 text-sm text-slate-600">Explanation: {item.explanation}</p>}
              {item.reviewFeedback && <p className="mt-1 text-sm text-slate-600">Review: {item.reviewFeedback}</p>}
            </li>
          ))}</ul>
          {result.reviewUnavailable && result.status!=="pending_review" && <p className="mt-3 text-sm text-slate-600">The score was saved, but detailed question review is unavailable or disabled.</p>}
          {result.passed && <p className="mt-3 text-sm font-semibold text-emerald-800">{currentTest.placementType === "module" ? (result.courseCompleted ? "Your module is complete." : "Test passed. Complete the module's required learning time to finish it.") : "Test passed."}</p>}
          {!result.passed && canRetry && <button type="button" onClick={reset} className="mt-3 min-h-11 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white">Retry test</button>}
          {!result.passed && result.status!=="pending_review" && allLocked && <p className="mt-3 text-sm font-semibold text-amber-900">Your submitted answers are locked. Contact an administrator if this attempt needs review.</p>}
        </div>
      )}
      {!loading && !loadError && !unavailable && !result && !currentTest.configurationError && (timerReady||pending) && (
        <form onSubmit={submit} className="mt-4 space-y-3">
          {questions.map((question, index) => {
            const frozen = locked(question.id);
            const disabled = frozen || busy || !canSubmit || Boolean(pending);
            return (
              <fieldset key={question.id} disabled={disabled} className={`rounded-2xl border p-4 ${frozen ? "border-amber-200 bg-amber-50/40" : "border-slate-200 bg-slate-50/70"}`}>
                <legend className="sr-only">Question {index + 1}</legend>
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-400">Question {index + 1} · {question.points} {question.points === 1 ? "point" : "points"}{frozen && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-700">Locked</span>}</p>
                <h3 dir={rtl?"rtl":"auto"} lang={rtl?"ur":undefined} className="mt-2 break-words text-base font-extrabold leading-7 text-slate-900">{translation?.questions?.[question.id]?.question||question.question}</h3>
                {(question.questionType === "multiple_choice" || question.questionType === "true_false") && <div className="mt-3 grid gap-2">{(question.questionType === "true_false" ? ["True", "False"] : question.options).map((option,optionIndex) => (
                  <label key={option} className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 py-3 text-sm ${disabled ? "cursor-not-allowed border-slate-200 bg-white/60 text-slate-500" : "cursor-pointer border-slate-200 bg-white text-slate-700 hover:border-blue-200"} ${answers[question.id] === option ? "border-blue-400 bg-blue-50 text-blue-800" : ""}`}>
                    <input type="radio" name={`q-${question.id}-${currentTest.id}`} value={option} checked={answers[question.id] === option} onChange={(event) => { const value = event.currentTarget.value; setAnswers((current) => ({ ...current, [question.id]: value })); }} className="h-4 w-4 shrink-0 accent-blue-700" /><span dir={rtl?"rtl":"auto"} className="min-w-0 break-words">{optionLabel(question,option,optionIndex)}</span>
                  </label>
                ))}</div>}
                {question.questionType === "multiple_select" && <div className="mt-3 grid gap-2"><p className="text-xs text-slate-500">Select all correct answers.</p>{question.options.map((option,optionIndex)=><label key={option} className="flex min-h-12 items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900"><input type="checkbox" checked={decodeSelections(answers[question.id]).includes(option)} onChange={(event)=>{const checked=event.currentTarget.checked;setAnswers((old)=>{const previous=decodeSelections(old[question.id]);const next=checked?[...previous,option]:previous.filter((value)=>value!==option);return {...old,[question.id]:next.length?JSON.stringify(next.sort()):""};});}} className="h-5 w-5 shrink-0 accent-blue-700"/><span dir={rtl?"rtl":"auto"} className="min-w-0 break-words">{optionLabel(question,option,optionIndex)}</span></label>)}</div>}
                {["short_answer","fill_blank"].includes(question.questionType) && <label className="mt-3 block"><span className="sr-only">Answer to question {index + 1}</span><input type="text" maxLength={4000} value={answers[question.id] ?? ""} onChange={(event) => { const value = event.currentTarget.value; setAnswers((current) => ({ ...current, [question.id]: value })); }} className="min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm" dir="auto" placeholder={rtl?"اپنا جواب لکھیں":"Type your answer"} autoComplete="off" /></label>}
                {["long_answer","scenario","case_study","practical","analytical"].includes(question.questionType)&&<label className="mt-3 block"><span className="sr-only">Answer to question {index+1}</span><textarea rows={5} maxLength={4000} value={answers[question.id]??""} onChange={(event)=>{const value=event.currentTarget.value;setAnswers((old)=>({...old,[question.id]:value}));}} className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-900" dir="auto" placeholder={rtl?"اپنا جواب لکھیں":"Write your answer"}/><span className="text-xs text-slate-500">Administrator review is required.</span></label>}
              </fieldset>
            );
          })}
          <button type="submit" disabled={busy || !canSubmit || (!timerReady&&!pending)} className="min-h-12 w-full rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-900/10 disabled:opacity-60 sm:w-auto">{busy ? "Checking answers..." : pending ? "Resend same submission" : "Submit test"}</button>
        </form>
      )}
    </section>
  );
}

function TrainingTest({ course, onCompleted }) {
  return course.test ? <TestRunner test={course.test} courseSlug={course.slug} onCompleted={onCompleted} alreadyPassed={course.testPassed} /> : null;
}

function CourseView({ slug, sectionSlug = null }) {
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [progressError, setProgressError] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("order");
  const courseRef = useRef(null);
  const pageEpoch = useRef(0);
  const refreshEpoch = useRef(0);
  const visibleResources = useRef(new Map());
  const readyResources = useRef(new Map());
  courseRef.current = course;
  const isAdmin = Boolean(getCurrentUser()?.role === "admin");

  const onResourceReady = useCallback((resourceId, ready) => {
    readyResources.current.set(String(resourceId), Boolean(ready));
  }, []);

  // Native video play events are captured before another player can continue.
  useEffect(() => {
    const onPlay = (event) => {
      const target = event.target;
      if (target?.tagName === "VIDEO") document.querySelectorAll("video").forEach((other) => { if (other !== target && !other.paused) other.pause(); });
    };
    document.addEventListener("play", onPlay, true);
    return () => {
      document.removeEventListener("play", onPlay, true);
      document.querySelectorAll("video").forEach((element) => { if (!element.paused) element.pause(); });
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
    const identity = () => { const user = getCurrentUser(); return JSON.stringify([user?.id, user?.role, user?.selectedRoleId]); };
    let scope = identity();
    loadCourse();
    const authChanged = () => {
      if (scope === identity()) return;
      scope = identity();
      readyResources.current.clear();
      setCourse(null);
      loadCourse();
    };
    window.addEventListener("zd:content-change", loadCourse);
    window.addEventListener("zd:auth-change", authChanged);
    window.addEventListener("storage", authChanged);
    return () => {
      pageEpoch.current += 1;
      window.removeEventListener("zd:content-change", loadCourse);
      window.removeEventListener("zd:auth-change", authChanged);
      window.removeEventListener("storage", authChanged);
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
  }, [course?.slug, resourceSignature, loading, sectionSlug, search, sort]);

  // This is the page's only heartbeat. A second PDF timer used to compete with it for
  // the same elapsed seconds. Attribute each visible interval once and flush on a scope change.
  useEffect(() => {
    if (loading || !course?.slug || isAdmin) return undefined;
    const courseSlug = course.slug;
    const userScope = () => { const user = getCurrentUser(); return JSON.stringify([user?.id, user?.role, user?.selectedRoleId]); };
    const initialScope = userScope();
    let mounted = true;
    let lastTick = performance.now();
    let segment = null;
    let playbackSample = null;
    const queue = [];
    let sending = false;

    const scope = () => {
      const current = courseRef.current;
      if (!current || current.slug !== courseSlug || userScope() !== initialScope || document.visibilityState !== "visible") return null;
      const allResources = sectionSlug
        ? current.sections.filter((section) => section.slug === sectionSlug).flatMap((section) => section.resources.map((resource) => ({ resource, section })))
        : current.resources.map((resource) => ({ resource, section: null }));
      // A focused native dialog makes the underlying cards inert; choose the
      // actual open PDF rather than whichever underlying card intersects most.
      const videoDialog = document.querySelector("dialog[data-video-reader-id][open]");
      if (videoDialog) {
        const videoId = videoDialog.getAttribute("data-video-reader-id");
        const item = allResources.find(({ resource }) => String(resource.id) === videoId && resource.type === "video" && resource.isUnlocked !== false);
        const element = videoDialog.querySelector("video");
        if (!item || !element) return null;
        return { key: "resource:" + videoId, resourceId: item.resource.id, sectionSlug: item.section?.slug || null, element };
      }
      const readerId = document.querySelector("dialog[data-pdf-reader-id][open]")?.getAttribute("data-pdf-reader-id");
      if (readerId != null) {
        const item = allResources.find(({ resource }) => String(resource.id) === readerId && resource.type === "pdf" && resource.isUnlocked !== false);
        if (!item || !readyResources.current.get(readerId)) return null;
        return { key: "resource:" + readerId, resourceId: item.resource.id, sectionSlug: item.section?.slug || null };
      }
      const candidates = allResources.filter(({ resource }) => resource.isUnlocked !== false && visibleResources.current.has(String(resource.id)));
      candidates.sort((left, right) => (visibleResources.current.get(String(right.resource.id)) || 0) - (visibleResources.current.get(String(left.resource.id)) || 0));
      const selected = candidates[0];
      if (!selected) {
        const text = [...document.querySelectorAll("[data-learning-text]")].find((node) => node.textContent.trim() && node.getBoundingClientRect().bottom > 0 && node.getBoundingClientRect().top < window.innerHeight);
        const bounds = text?.getBoundingClientRect();
        if (!text || !text.textContent.trim() || !bounds || bounds.bottom <= 0 || bounds.top >= window.innerHeight) return null;
        return { key: sectionSlug ? "section:" + sectionSlug : "course", resourceId: null, sectionSlug };
      }
      const { resource, section } = selected;
      const id = String(resource.id);
      if (resource.type === "pdf" && !readyResources.current.get(id)) return null;
      if (resource.type === "video") return null; // only an open, qualifying native video earns time
      return { key: `resource:${id}`, resourceId: resource.id, sectionSlug: section?.slug || null };
    };

    const send = async () => {
      if (sending) return;
      sending = true;
      try {
        while (queue.length) {
          const pending = queue.shift();
          if (userScope() !== initialScope) continue;
          const controller = new AbortController();
          const timeout = window.setTimeout(() => controller.abort(), 20000);
          try {
            const saved = await recordTime(courseSlug, pending.seconds, pending.sectionSlug, pending.resourceId, { keepalive: true, signal: controller.signal, videoIntervals: pending.videoIntervals, videoPositionMs: pending.videoPositionMs });
            if (mounted && userScope() === initialScope) {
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
      if (seconds > 0) queue.push({ key: segment.key, resourceId: segment.resourceId, sectionSlug: segment.sectionSlug, seconds, videoIntervals: segment.videoIntervals, videoPositionMs: segment.videoPositionMs });
      segment = keepFraction && !segment.videoIntervals ? { ...segment, seconds: segment.seconds - seconds } : null;
      if (queue.length) void send();
    };

    const tick = () => {
      const now = performance.now();
      // Do not backfill background throttling, suspended tabs or long inactive gaps.
      const elapsed = Math.max(0, Math.min(2, (now - lastTick) / 1000));
      lastTick = now;
      const active = scope();
      if (!active) { playbackSample = null; enqueue(); return; }
      if (segment && segment.key !== active.key) enqueue();
      if (active.element) {
        const video = active.element;
        const sample = samplePlayback(playbackSample, {
          key: active.key, now, currentTime: video.currentTime, paused: video.paused,
          seeking: video.seeking, ended: video.ended, readyState: video.readyState,
          playbackRate: video.playbackRate, epoch: video.dataset.playbackEpoch,
        });
        playbackSample = sample.state;
        if (!sample.interval) { enqueue(); return; }
        segment ||= { key: active.key, resourceId: active.resourceId, sectionSlug: active.sectionSlug, seconds: 0, videoIntervals: [] };
        segment.videoIntervals = mergePlaybackIntervals(segment.videoIntervals, sample.interval);
        segment.videoPositionMs = sample.interval.end;
        segment.seconds += (sample.interval.end - sample.interval.start) / 1000;
        if (segment.seconds >= 15) enqueue();
        return;
      }
      playbackSample = null;
      segment ||= { ...active, seconds: 0 };
      segment.seconds += elapsed;
      if (segment.seconds >= 15) enqueue(true);
    };

    const onVisibility = () => {
      lastTick = performance.now();
      playbackSample = null;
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
  }, [course?.slug, isAdmin, refreshCourse, loading, sectionSlug]);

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

  if (sectionSlug) {
    const section = course.sections.find((item) => item.slug === sectionSlug);
    const back = "/training/" + encodeURIComponent(course.slug);
    if (!section) return <section className="mx-auto max-w-5xl px-4 py-10"><p role="alert" className="zd-section-card rounded-xl border p-5">This section is unavailable for your selected role or has been unpublished.</p><Link href={back} className="mt-4 inline-flex min-h-11 items-center gap-2 font-bold text-blue-700"><ArrowLeft size={16} /> Back to module</Link></section>;
    const resources = section.resources.filter((resource) => resource.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
    if (sort === "title") resources.sort((a, b) => a.title.localeCompare(b.title));
    if (sort === "progress") resources.sort((a, b) => b.progressSeconds - a.progressSeconds);
    return <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap gap-2 text-sm text-slate-500 dark:text-slate-400"><Link href="/training">Training</Link><span aria-hidden="true">/</span><Link href={back}>{course.title}</Link><span aria-hidden="true">/</span><span aria-current="page" className="font-semibold">{section.title}</span></nav>
      <Link href={back} className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold dark:border-slate-700"><ArrowLeft size={16} /> Back to module</Link>
      <p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">Section learning library</p><h1 className="mt-2 text-3xl font-extrabold text-slate-950 dark:text-white">{section.title}</h1>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{section.resources.length} learning materials · Select an available item to open its reader.</p>
      {section.content.trim() && <div data-learning-text="section" className="mt-5"><SectionContent section={section} /></div>}
      <div className="zd-section-card my-6 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row">
        <label className="min-w-0 flex-1"><span className="sr-only">Search documents</span><input aria-label="Search documents" className="min-h-11 w-full rounded-xl border border-slate-200 bg-transparent px-3 dark:border-slate-700" placeholder="Search PDFs, videos and images" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label className="flex items-center gap-2 text-sm">Sort by <select aria-label="Sort documents" value={sort} onChange={(event) => setSort(event.target.value)} className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-800"><option value="order">Admin order</option><option value="title">Title</option><option value="progress">Learning time</option></select></label>
      </div>
      {resources.length ? <ResourceSequence resources={resources} course={course} isAdmin={isAdmin} onReadyChange={onResourceReady} onTestCompleted={onTestCompleted} /> : <p className="zd-section-card rounded-xl border p-5 text-sm">{section.resources.length ? "No learning materials match your search." : "This section has no resources yet."}</p>}
      {section.tests?.map((assessment)=><TestRunner key={assessment.id} test={assessment} courseSlug={course.slug} onCompleted={onTestCompleted}/>)}
      {progressError && <p role="status" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">{progressError}</p>}
    </section>;
  }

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
          <div className="flex min-w-0 items-start gap-4"><span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-50 to-cyan-100 text-blue-700 sm:h-16 sm:w-16"><CourseIcon name={course.icon} className="h-8 w-8" /></span><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[0.17em] text-blue-700">Training module</p><h1 className="mt-1 break-words text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">{course.title}</h1><p className="mt-3 bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-600 bg-clip-text text-2xl font-black leading-tight text-transparent sm:text-3xl">{course.heroHeading || course.title}</p><p data-learning-text="course" className="mt-3 max-w-3xl whitespace-pre-line text-sm font-semibold leading-7 text-slate-700 sm:text-base">{course.heroDescription || ""}</p>{course.overview && <p data-learning-text="course" className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-7 text-slate-600">{course.overview}</p>}</div></div>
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
          const pdfCount = section.resources.filter((resource) => resource.type === "pdf").length;
          const videoCount = section.resources.filter((resource) => resource.type === "video").length;
          const completed = section.resources.filter((resource) => resource.isCompleted).length;
          return <Link key={section.id || section.slug} href={"/training/" + encodeURIComponent(course.slug) + "/sections/" + encodeURIComponent(section.slug)} className="zd-section-card flex min-h-24 items-center gap-4 rounded-2xl border p-4 transition hover:border-blue-400 sm:p-5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-800 dark:bg-blue-950 dark:text-blue-300"><FileText size={22} /></span>
            <div className="min-w-0 flex-1"><h3 className="font-bold text-slate-950 dark:text-white">{section.title}</h3><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{pdfCount} PDFs · {videoCount} videos · {completed}/{section.resources.length} complete</p></div>
            <span className="shrink-0 text-sm font-semibold text-blue-700 dark:text-blue-300">Open →</span>
          </Link>;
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

export default function CourseClient({ slug, sectionSlug = null }) {
  return <AuthGuard><CourseView key={slug + ":" + (sectionSlug || "")} slug={slug} sectionSlug={sectionSlug} /></AuthGuard>;
}
