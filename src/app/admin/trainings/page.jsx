"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Clock3, Layers3 } from "lucide-react";
import { getAdminCourses } from "@/lib/content";
import { CourseIcon } from "@/lib/icons";

export default function AdminTrainingsPage() {
  const [courses, setCourses] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getAdminCourses().then((items) => { if (active) setCourses(items); }).catch((requestError) => { if (active) setError(requestError.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Content library</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">Training courses</h2></div><p className="text-xs text-slate-500">Course settings, media sequence, and test builder</p></div>
      {error && <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</div>}
      {loading ? <div className="rounded-2xl bg-white/70 p-10 text-center text-sm text-slate-500">Loading courses…</div> : <div className="space-y-3">{courses.map((course, index) => <Link key={course.slug} href={`/admin/trainings/${course.slug}`} className="group flex flex-col gap-4 rounded-3xl border border-white/80 bg-white/80 p-5 shadow-lg shadow-blue-950/5 transition hover:-translate-y-0.5 hover:border-blue-100 hover:shadow-xl sm:flex-row sm:items-center"><span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-700"><CourseIcon name={course.icon} /></span><div className="min-w-0 flex-1"><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Training {String(index + 1).padStart(2, "0")}</p><h3 className="mt-1 truncate text-lg font-extrabold text-slate-900 group-hover:text-blue-700">{course.title}</h3><p className="mt-1 line-clamp-2 text-sm text-slate-500">{course.heroDescription || course.overview}</p></div><div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500"><span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1.5"><Clock3 size={13} /> {course.estimatedMinutes} min</span><span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1.5 text-indigo-700"><Layers3 size={13} /> {(course.resources?.length || 0) + (course.subsections || []).reduce((sum, section) => sum + (section.resources?.length || 0), 0)} resources</span><ArrowRight size={17} className="text-blue-700" /></div></Link>)}{!courses.length && <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center text-sm text-slate-500">No courses returned from the Laravel API.</div>}</div>}
    </div>
  );
}
