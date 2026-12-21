"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  PlayCircle,
} from "lucide-react";
import AuthGuard from "@/components/AuthGuard";
import { getCurrentUser } from "@/lib/auth";
import { getTrainingCourse } from "@/lib/content";
import { recordTime } from "@/lib/progress";
import { CourseIcon } from "@/lib/icons";
import { trainingFields } from "@/lib/trainingData";

function formatMinutes(seconds) {
  const value = Number(seconds || 0) / 60;
  return value === 0
    ? "0"
    : value < 1
    ? value.toFixed(1)
    : Number.isInteger(value)
    ? String(value)
    : value.toFixed(1);
}

function safeUrl(value) {
  const source = String(value || "").trim();
  if (!source) return "";
  if (source.startsWith("/") || source.startsWith("data:")) return source;
  try {
    const url = new URL(source);
    return url.protocol === "https:" || url.protocol === "http:" ? source : "";
  } catch {
    return "";
  }
}

function videoEmbed(value) {
  const source = safeUrl(value);
  if (!source) return "";
  try {
    const url = new URL(source, "https://portal.local");
    if (url.hostname === "youtu.be")
      return `https://www.youtube.com/embed/${url.pathname.slice(1)}`;
    if (url.hostname.endsWith("youtube.com")) {
      if (url.pathname === "/watch" && url.searchParams.get("v"))
        return `https://www.youtube.com/embed/${url.searchParams.get("v")}`;
      if (url.pathname.startsWith("/shorts/"))
        return `https://www.youtube.com/embed/${url.pathname.split("/")[2]}`;
    }
    return source;
  } catch {
    return "";
  }
}

function ResourceSequence({ resources = [], label = "Training" }) {
  if (!resources.length) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-white/55 p-5 text-sm text-slate-500">
        No videos, documents, or images have been added to this section yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {resources.map((resource, index) => {
        const url = safeUrl(resource.url);
        const number = String(index + 1).padStart(2, "0");

        if (resource.type === "video") {
          const embed = videoEmbed(url);
          return (
            <article
              key={resource.id}
              className="animate-fade-up overflow-hidden rounded-3xl border border-white/80 bg-white/80 shadow-lg shadow-blue-950/5"
            >
              <div className="flex items-center gap-2 px-5 pt-4 text-xs font-bold uppercase tracking-[0.16em] text-blue-700">
                <PlayCircle size={15} /> {number} · Video
              </div>
              {embed ? (
                <iframe
                  src={embed}
                  title={resource.title}
                  className="mt-3 aspect-video w-full bg-slate-950"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  loading="lazy"
                />
              ) : (
                <div className="m-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">
                  This video URL is invalid.
                </div>
              )}
              <div className="px-5 py-4">
                <h4 className="font-bold text-slate-900">{resource.title}</h4>
                {url && (
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                  >
                    Open video <ExternalLink size={13} />
                  </a>
                )}
              </div>
            </article>
          );
        }

        if (resource.type === "pdf") {
          return (
            <article
              key={resource.id}
              className="animate-fade-up overflow-hidden rounded-3xl border border-white/80 bg-white/80 shadow-lg shadow-blue-950/5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
                    <FileText size={21} />
                  </span>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-700">
                      {number} · PDF / SOP
                    </p>
                    <h4 className="mt-1 font-bold text-slate-900">{resource.title}</h4>
                  </div>
                </div>
                {url && (
                  <div className="flex gap-2">
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-bold text-white"
                    >
                      Open PDF
                    </a>
                    <a
                      href={url}
                      download
                      className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-700"
                    >
                      Download
                    </a>
                  </div>
                )}
              </div>
              {url && (
                <details className="border-t border-slate-100">
                  <summary className="cursor-pointer px-5 py-3 text-xs font-semibold text-slate-500">
                    Preview document
                  </summary>
                  <iframe
                    src={url}
                    title={`${label} ${resource.title}`}
                    className="h-[420px] w-full border-t border-slate-100 bg-white"
                  />
                </details>
              )}
            </article>
          );
        }

        if (resource.type === "image") {
          return (
            <figure
              key={resource.id}
              className="animate-fade-up overflow-hidden rounded-3xl border border-white/80 bg-white/80 shadow-lg shadow-blue-950/5"
            >
              <div className="flex items-center gap-2 px-5 pt-4 text-xs font-bold uppercase tracking-[0.16em] text-blue-700">
                <ImageIcon size={15} /> {number} · Image
              </div>
              {url ? (
                <img
                  src={url}
                  alt={resource.title || `${label} reference ${index + 1}`}
                  className="mt-3 max-h-[560px] w-full object-contain bg-slate-50"
                  loading="lazy"
                />
              ) : (
                <div className="p-5 text-sm text-slate-500">Image URL unavailable.</div>
              )}
              <figcaption className="px-5 py-4 text-sm font-semibold text-slate-700">
                {resource.title}
              </figcaption>
            </figure>
          );
        }

        return null;
      })}
    </div>
  );
}

function CourseView({ slug }) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [course, setCourse] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);
  const [activeSectionSlug, setActiveSectionSlug] = useState(null);
  const [justCompleted, setJustCompleted] = useState(false);
  const courseRef = useRef(null);
  const activeSectionRef = useRef(null);
  const completedRef = useRef(false);

  courseRef.current = course;
  activeSectionRef.current = activeSectionSlug;
  completedRef.current = Boolean(course?.isCompleted);

  const loadCourse = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const currentUser = getCurrentUser();
      const item = await getTrainingCourse(slug);
      setUser(currentUser);
      setCourse(item);
      setActiveSectionSlug(item.subsections?.[0]?.slug || null);
      setLocked(false);
    } catch (requestError) {
      if (requestError.status === 403) {
        setLocked(true);
        router.replace("/training?locked=1");
      } else {
        setError(requestError.message || "Could not load this training.");
      }
    } finally {
      setLoading(false);
    }
  }, [router, slug]);

  useEffect(() => {
    loadCourse();
  }, [loadCourse]);

  useEffect(() => {
    const refreshOnContentChange = () => loadCourse();
    window.addEventListener("zd:content-change", refreshOnContentChange);
    return () => window.removeEventListener("zd:content-change", refreshOnContentChange);
  }, [loadCourse]);

  useEffect(() => {
    if (!user?.email || !course) return undefined;
    let checkpoint = Date.now();
    let busy = false;
    let active = true;

    const flushTime = async (updateView = true, flushAtVisibilityBoundary = false) => {
      if (busy) return;
      if (!flushAtVisibilityBoundary && document.visibilityState !== "visible") {
        checkpoint = Date.now();
        return;
      }
      const checkpointAtStart = checkpoint;
      const elapsed = Math.floor((Date.now() - checkpointAtStart) / 1000);
      const seconds = Math.min(120, elapsed);
      if (seconds < 1) return;
      busy = true;
      try {
        const result = await recordTime(course.slug, seconds, activeSectionRef.current);
        if (checkpoint === checkpointAtStart)
          checkpoint = checkpointAtStart + seconds * 1000;
        if (active && updateView) {
          setCourse((current) => {
            if (!current) return current;
            const sections = (current.subsections || []).map((section) =>
              section.slug === result.sectionSlug
                ? {
                    ...section,
                    progressSeconds: result.sectionSeconds,
                    isCompleted:
                      result.sectionSeconds >= section.estimatedMinutes * 60,
                  }
                : section
            );
            return {
              ...current,
              progressSeconds: result.courseSeconds,
              isCompleted: result.courseCompleted,
              subsections: sections,
            };
          });
          if (!completedRef.current && result.courseCompleted)
            setJustCompleted(true);
        }
      } catch (requestError) {
        if (active && updateView)
          setError(
            requestError.message ||
              "Training time could not be saved. Keep the API online and try again."
          );
      } finally {
        busy = false;
      }
    };

    const timer = window.setInterval(() => {
      void flushTime();
    }, 60_000);

    const visibilityHandler = () => {
      if (document.visibilityState === "hidden") {
        if (busy) {
          checkpoint = Date.now();
        } else {
          void flushTime(true, true).finally(() => {
            checkpoint = Date.now();
          });
        }
      } else {
        checkpoint = Date.now();
      }
    };
    document.addEventListener("visibilitychange", visibilityHandler);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visibilityHandler);
      void flushTime(false, true);
    };
  }, [course?.estimatedMinutes, course?.slug, user?.email]);

  const field = useMemo(
    () => trainingFields.find((item) => item.slug === slug),
    [slug]
  );
  const target = Number(course?.estimatedMinutes || field?.estimatedMinutes || 1);
  const progressPercent = Math.min(
    100,
    Math.round((Number(course?.progressSeconds || 0) / (target * 60)) * 100)
  );
  const nextField =
    trainingFields[trainingFields.findIndex((item) => item.slug === slug) + 1];

  if (loading)
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-5xl items-center justify-center px-4 text-sm font-semibold text-slate-500">
        Opening your training…
      </div>
    );

  if (locked)
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <p className="text-3xl">🔒</p>
        <h1 className="mt-3 text-2xl font-black text-slate-900">
          This training is locked
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Complete the previous module's time requirement to continue.
        </p>
        <Link
          href="/training"
          className="mt-6 inline-flex rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white"
        >
          Back to training
        </Link>
      </div>
    );

  if (error && !course)
    return (
      <section className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="text-2xl font-black text-slate-900">
          Training could not be loaded
        </h1>
        <p className="mt-2 text-sm text-rose-700">{error}</p>
        <button
          type="button"
          onClick={loadCourse}
          className="mt-5 rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white"
        >
          Retry
        </button>
      </section>
    );

  if (!course || !field)
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="text-2xl font-black text-slate-900">Training not found</h1>
        <Link
          href="/training"
          className="mt-5 inline-flex text-sm font-bold text-blue-700"
        >
          Back to training
        </Link>
      </div>
    );

  return (
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <Link
        href="/training"
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/70 px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:border-blue-200 hover:text-blue-700"
      >
        <ArrowLeft size={15} /> All training
      </Link>

      <header className="animate-fade-up relative mt-5 overflow-hidden rounded-[2rem] border border-white/80 bg-white/80 p-6 shadow-xl shadow-blue-950/5 backdrop-blur-sm sm:p-9">
        <div className="absolute -right-20 -top-28 h-72 w-72 rounded-full bg-cyan-100/60 blur-3xl" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl bg-gradient-to-br from-blue-50 to-cyan-100 text-blue-700">
              <CourseIcon name={course.icon} className="h-8 w-8" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.17em] text-blue-700">
                Training {String(field.id).padStart(2, "0")}
              </p>
              <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
                {course.heroHeading || course.title}
              </h1>
              <p className="mt-3 max-w-3xl text-base font-semibold leading-7 text-slate-700">
                {course.heroDescription || course.overview}
              </p>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600">
                {course.overview}
              </p>
            </div>
          </div>
          <div className="shrink-0 rounded-2xl border border-blue-100 bg-blue-50/80 px-4 py-3 sm:min-w-52">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-700">
              <Clock3 size={14} /> Time spent
            </p>
            <p className="mt-1 text-xl font-black text-slate-900">
              {formatMinutes(course.progressSeconds)}{" "}
              <span className="text-sm font-semibold text-slate-500">
                / {target} min
              </span>
            </p>
          </div>
        </div>
        <div className="mt-6 h-2.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              course.isCompleted
                ? "bg-emerald-500"
                : "bg-gradient-to-r from-blue-700 to-cyan-500"
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <div className="mt-2 flex justify-between gap-3 text-xs font-semibold text-slate-500">
          <span>
            {course.isCompleted
              ? "Time requirement completed"
              : "Time is saved to your account while this training is open"}
          </span>
          <span>{progressPercent}%</span>
        </div>
      </header>

      {error && (
        <div
          className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm font-medium text-amber-800"
          role="status"
        >
          {error}
        </div>
      )}

      {justCompleted && (
        <div
          className="mt-5 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-semibold text-emerald-800"
          role="status"
        >
          <CheckCircle2 size={18} />
          {nextField
            ? `${nextField.title} is now unlocked!`
            : "You completed the final training."}
          <Link
            href="/training"
            className="ml-auto inline-flex items-center gap-1 font-bold underline"
          >
            Continue <ArrowRight size={14} />
          </Link>
        </div>
      )}

      {course.isCompleted && !justCompleted && (
        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-semibold text-emerald-800">
          <CheckCircle2 size={18} />
          {nextField
            ? `${nextField.title} is available in your training list.`
            : "You completed the full training sequence."}
        </div>
      )}

      {course.subsections?.length > 0 && (
        <section className="mt-9">
          <div className="mb-4">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">
              Project playbook
            </p>
            <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">
              Explore the sections
            </h2>
          </div>
          <div className="space-y-4">
            {course.subsections.map((section, index) => (
              <details
                key={section.slug}
                className="group overflow-hidden rounded-3xl border border-white/80 bg-white/80 shadow-lg shadow-blue-950/5 backdrop-blur-sm"
                open={activeSectionSlug === section.slug}
                onToggle={(event) => {
                  // ✅ open ki value pehle capture karein (currentTarget sync mein null ho sakta hai)
                  const isOpen =
                    event.currentTarget?.open ?? event.target?.open ?? false;
                  setActiveSectionSlug((current) =>
                    isOpen
                      ? section.slug
                      : current === section.slug
                      ? null
                      : current
                  );
                }}
              >
                <summary className="flex cursor-pointer items-center justify-between gap-4 px-5 py-5 sm:px-6">
                  <div className="flex items-center gap-4">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-sm font-black text-blue-700">
                      0{index + 1}
                    </span>
                    <div>
                      <h3 className="text-lg font-extrabold text-slate-900">
                        {section.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {section.estimatedMinutes} min ·{" "}
                        {formatMinutes(section.progressSeconds)} min tracked ·
                        resources shown in order
                      </p>
                    </div>
                  </div>
                  <span className="flex items-center gap-2 text-xs font-bold text-blue-700">
                    {section.isCompleted && (
                      <CheckCircle2 size={16} className="text-emerald-600" />
                    )}
                    <span className="transition group-open:rotate-90">›</span>
                  </span>
                </summary>
                <div className="border-t border-slate-100 px-5 pb-6 pt-5 sm:px-6">
                  <p className="whitespace-pre-line text-sm leading-7 text-slate-600">
                    {section.content}
                  </p>
                  <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-500"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (Number(section.progressSeconds || 0) /
                              (Number(section.estimatedMinutes || 1) * 60)) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                  <h4 className="mb-3 mt-6 text-sm font-extrabold text-slate-900">
                    Resources for {section.title}
                  </h4>
                  <ResourceSequence
                    resources={section.resources}
                    label={section.title}
                  />
                </div>
              </details>
            ))}
          </div>
        </section>
      )}

      <section className="mt-9">
        <div className="mb-4">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">
            Ordered learning materials
          </p>
          <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">
            {course.title} resources
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Videos, PDFs, and images follow the sequence set by your training
            administrator.
          </p>
        </div>
        <ResourceSequence resources={course.resources} label={course.title} />
      </section>

      <div className="mt-9 flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-r from-blue-800 to-cyan-600 p-6 text-white sm:flex-row sm:items-center sm:p-7">
        <div>
          <p className="text-lg font-extrabold">Ready for the next step?</p>
          <p className="mt-1 text-sm text-blue-50">
            Your course time is saved to your account automatically.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/training"
            className="rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/20"
          >
            Training overview
          </Link>
          <Link
            href="/apply"
            className="rounded-xl bg-white px-4 py-3 text-sm font-bold text-blue-800 transition hover:bg-blue-50"
          >
            Apply for a role
          </Link>
        </div>
      </div>
    </section>
  );
}

export default function CourseClient({ slug }) {
  return (
    <AuthGuard>
      <CourseView slug={slug} />
    </AuthGuard>
  );
}