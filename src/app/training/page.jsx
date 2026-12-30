"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Clock3, LockKeyhole, Sparkles } from "lucide-react";
import AuthGuard from "@/components/AuthGuard";
import RolePicker from "@/components/RolePicker";
import { getCurrentUser, refreshCurrentUser } from "@/lib/auth";
import { getTrainingCourses } from "@/lib/content";
import { CourseIcon } from "@/lib/icons";

function formatMinutes(seconds) {
  return Math.floor(Number(seconds || 0) / 60);
}

function TrainingCard({ course, index, previousTitle, isAdmin = false }) {
  // Admins never see locked logic or progress bars — every module is unlocked for them.
  const unlocked = isAdmin || Boolean(course.isUnlocked);
  const estimate = Math.max(1, Number(course.estimatedMinutes || 1));
  const spent = formatMinutes(course.progressSeconds);
  const completed = Boolean(course.isCompleted);
  const percent = Math.min(100, Math.round((Number(course.progressSeconds || 0) / (estimate * 60)) * 100));
  const card = (
    <article className={`group relative h-full overflow-hidden rounded-2xl border p-5 backdrop-blur transition duration-300 sm:p-6 ${unlocked ? "border-white/80 bg-white/80 shadow-lg shadow-blue-950/5 hover:-translate-y-1 hover:border-blue-100 hover:shadow-xl" : "pointer-events-none border-slate-200 bg-slate-100/80 opacity-60 grayscale"}`}>
      <div className={`absolute inset-x-0 top-0 h-1 ${unlocked ? "bg-gradient-to-r from-blue-600 to-cyan-400" : "bg-slate-300"}`} />
      <div className="flex items-start justify-between gap-3">
        <span className={`flex h-14 w-14 items-center justify-center rounded-2xl ${unlocked ? "bg-gradient-to-br from-blue-50 to-cyan-50 text-blue-700" : "bg-slate-200 text-slate-500"}`}><CourseIcon name={course.icon} /></span>
        {completed ? <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">✅ Completed</span> : unlocked ? <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">{spent > 0 ? "In progress" : "Ready to start"}</span> : <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600">🔒 Locked <LockKeyhole size={13} /></span>}
      </div>
      <p className="mt-5 text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Training {String(index + 1).padStart(2, "0")}</p>
      <h2 className={`mt-2 text-xl font-extrabold ${unlocked ? "text-slate-900 group-hover:text-blue-700" : "text-slate-600"}`}>{course.title}</h2>
      <p className="mt-2 min-h-[3.5rem] text-sm leading-6 text-slate-600">{course.shortDesc || course.shortDescription || course.heroDescription || course.overview}</p>
      <div className="mt-5 flex items-center justify-between gap-3 text-xs font-semibold text-slate-500"><span className="inline-flex items-center gap-1.5"><Clock3 size={14} /> {estimate} min</span>{unlocked && <span className="inline-flex items-center gap-1 text-blue-700">{completed ? "Review" : "Open training"}<ArrowRight size={14} className="transition-transform group-hover:translate-x-1" /></span>}</div>
      {!isAdmin && <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full transition-all ${completed ? "bg-emerald-500" : "bg-gradient-to-r from-blue-600 to-cyan-500"}`} style={{ width: `${percent}%` }} /></div>}
      {!unlocked && <p className="mt-4 rounded-xl bg-slate-200/70 px-3 py-2 text-xs font-medium leading-5 text-slate-600">Finish the required time in <strong>{previousTitle || "the previous training"}</strong> to unlock this training.</p>}
    </article>
  );
  return unlocked ? <Link href={`/training/${course.slug}`} className="block h-full rounded-2xl focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-300">{card}</Link> : <div className="h-full" aria-disabled="true">{card}</div>;
}

function TrainingDashboard() {
  const [courses, setCourses] = useState([]);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const loadVersion = useRef(0);

  const loadCourses = useCallback(async () => {
    const version = ++loadVersion.current;
    setError("");
    try {
      const items = await getTrainingCourses();
      if (version !== loadVersion.current) return;
      if (!Array.isArray(items)) throw new Error("The training catalogue could not be read. Please try again.");
      // The API catalogue is authoritative, including an empty role-filtered list.
      setCourses(items);
      // Refresh the user from the server so the RolePicker shows roles the admin may have
      // assigned after this learner last logged in — the stored session can be stale.
      try {
        const fresh = await refreshCurrentUser();
        if (version === loadVersion.current) setUser(fresh || getCurrentUser());
      } catch {
        if (version === loadVersion.current) setUser(getCurrentUser());
      }
    } catch (requestError) {
      if (version !== loadVersion.current) return;
      setCourses([]);
      setUser(getCurrentUser());
      setError(requestError.message || "Could not load your training modules. Please try again.");
    } finally {
      if (version === loadVersion.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCourses();
    window.addEventListener("zd:progress-change", loadCourses);
    window.addEventListener("zd:content-change", loadCourses);
    window.addEventListener("focus", loadCourses);
    return () => {
      loadVersion.current += 1;
      window.removeEventListener("zd:progress-change", loadCourses);
      window.removeEventListener("zd:content-change", loadCourses);
      window.removeEventListener("focus", loadCourses);
    };
  }, [loadCourses]);

  function handleRoleSelected(updated) {
    setUser(updated || getCurrentUser());
    setCourses([]);
    setLoading(true);
    loadCourses();
  }

  const completedCount = courses.filter((course) => course.isCompleted).length;
  const progressPercent = courses.length ? Math.round((completedCount / courses.length) * 100) : 0;

  if (loading) return <div className="mx-auto min-h-[50vh] max-w-6xl px-4 py-20 text-center text-sm font-semibold text-slate-500">Loading your learning path…</div>;

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <div className="animate-fade-up relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-800 via-blue-700 to-cyan-600 p-6 text-white shadow-xl shadow-blue-900/15 sm:p-10">
        <div className="absolute -right-16 -top-28 h-80 w-80 rounded-full border-[40px] border-white/[0.08]" />
        <div className="relative z-10 grid gap-8 md:grid-cols-[1fr_280px] md:items-end">
          <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-100">Your learning path</p><h1 className="mt-3 text-4xl font-black tracking-tight sm:text-5xl">Training that moves with you.</h1><p className="mt-4 max-w-2xl text-sm leading-7 text-blue-50 sm:text-base">Welcome, {user?.name || "learner"}. Meet the earlier modules’ time requirements to unlock the next training. Pass any published module test to complete that module. Your progress is saved to your account.</p></div>
          <div className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-sm"><div className="flex items-end justify-between gap-3"><div><p className="text-3xl font-black">{completedCount}<span className="text-lg font-semibold text-blue-100"> / {courses.length}</span></p><p className="mt-1 text-xs font-semibold text-blue-100">Trainings completed</p></div><Sparkles size={26} /></div><div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-white transition-all duration-700" style={{ width: `${progressPercent}%` }} /></div><p className="mt-2 text-right text-xs font-bold text-blue-50">{progressPercent}%</p></div>
        </div>
      </div>
      {user && <div className="mt-5"><RolePicker user={user} onSelected={handleRoleSelected} /></div>}
      <div className="mt-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">{courses.length} modules · one sequence</p><h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">Choose your next step</h2></div><p className="text-xs font-medium text-slate-500">Earlier time requirements unlock training; published module tests count toward completion.</p></div>
      {error && <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800" role="status">{error} <button type="button" onClick={loadCourses} className="ml-2 font-bold underline">Retry</button></div>}
      <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {courses.map((course, index) => <TrainingCard key={course.id || course.slug} course={course} index={index} previousTitle={courses[index - 1]?.title} isAdmin={user?.role === "admin"} />)}
      </div>
      {!error && !courses.length && <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white/65 p-12 text-center text-sm text-slate-500">No training modules are available for your current role selection.</div>}
    </section>
  );
}

export default function TrainingPage() {
  return <AuthGuard><TrainingDashboard /></AuthGuard>;
}
