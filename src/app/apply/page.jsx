"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BadgeCheck, ClipboardCheck, LoaderCircle, Send, ShieldCheck, UserRound } from "lucide-react";
import AuthGuard from "@/components/AuthGuard";
import { getTrainingCourses } from "@/lib/content";
import { saveApplication, submitApplicationTest } from "@/lib/applications";

const EMPTY_FORM = { name: "", email: "", phone: "", field: "", message: "" };

function ApplicationFlow() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [courses, setCourses] = useState([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [testOption, setTestOption] = useState("take");
  const [application, setApplication] = useState(null);
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getTrainingCourses().then((items) => { if (active) setCourses(items); }).catch((requestError) => { if (active) setError(requestError.message); }).finally(() => { if (active) setLoadingCourses(false); });
    return () => { active = false; };
  }, []);

  function updateForm(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleApplicationSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await saveApplication({ ...form, test_option: testOption });
      setApplication(response.application);
      if (testOption === "take") {
        setQuiz(response.quiz);
        setAnswers({});
      } else {
        setResult({ skipped: true, application: response.application });
      }
    } catch (requestError) {
      setError(requestError.message || "Your application could not be submitted.");
    } finally {
      setBusy(false);
    }
  }

  async function handleTestSubmit(event) {
    event.preventDefault();
    if (!quiz || !application) return;
    const missing = quiz.questions.find((question) => answers[question.id] === undefined);
    if (missing) {
      setError("Please answer every question before submitting the test.");
      document.getElementById(`question-${missing.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBusy(true);
    setError("");
    try {
      const submitted = await submitApplicationTest(application.id, answers);
      setResult(submitted);
      setApplication(submitted.application);
    } catch (requestError) {
      setError(requestError.message || "The test could not be submitted.");
    } finally {
      setBusy(false);
    }
  }

  const selectedCourse = courses.find((course) => course.slug === form.field);

  if (result) {
    const skipped = Boolean(result.skipped);
    const score = result.application?.testScore;
    const hasPassed = result.passed;
    return (
      <div className="animate-fade-up mx-auto max-w-2xl rounded-[2rem] border border-white/80 bg-white/85 p-8 text-center shadow-xl shadow-blue-950/5 backdrop-blur-sm sm:p-10">
        <span className={`mx-auto flex h-16 w-16 items-center justify-center rounded-3xl ${skipped ? "bg-blue-50 text-blue-700" : hasPassed ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}><BadgeCheck size={34} /></span>
        <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Application received</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950">{skipped ? "Your application is in." : hasPassed ? "Application and test complete." : "Application and test submitted."}</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">{skipped ? "You chose to apply without taking the test. This choice is recorded for the admin team." : `Your score: ${score ?? 0}% (${result.correctAnswers ?? 0}/${result.questionCount ?? result.application?.testTotal ?? 0}).`}</p>
        <div className="mt-5 grid gap-3 rounded-2xl bg-slate-50 p-4 text-left sm:grid-cols-2">
          <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Selected training</p><p className="mt-1 text-sm font-bold text-slate-800">{result.application?.fieldTitle || selectedCourse?.title || "—"}</p></div>
          <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Test choice</p><p className="mt-1 text-sm font-bold text-slate-800">{skipped ? "Applied without test" : "Test completed"}</p></div>
          <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Training time captured</p><p className="mt-1 text-sm font-bold text-slate-800">{Math.floor(Number(result.application?.totalTrainingSeconds || 0) / 60)} minutes</p></div>
          <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Application reference</p><p className="mt-1 text-sm font-bold text-slate-800">#{result.application?.id}</p></div>
        </div>
        <div className="mt-7 flex flex-wrap justify-center gap-3"><Link href="/training" className="rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white">Return to training</Link><Link href="/" className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700">Go to home</Link></div>
      </div>
    );
  }

  if (quiz && application) {
    return (
      <div className="animate-fade-up mx-auto max-w-3xl">
        <div className="rounded-[2rem] border border-white/80 bg-white/85 p-6 shadow-xl shadow-blue-950/5 backdrop-blur-sm sm:p-9">
          <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.17em] text-blue-700">Knowledge check · {quiz.questions.length} questions</p><h1 className="mt-2 text-3xl font-black tracking-tight text-slate-950">{quiz.title}</h1><p className="mt-2 text-sm leading-6 text-slate-500">This is the published, administrator-reviewed test for the selected training. Your answers are saved with this application.</p></div><span className="rounded-2xl bg-blue-50 p-3 text-blue-700"><ClipboardCheck size={26} /></span></div>
          {error && <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700" role="alert">{error}</div>}
          <form onSubmit={handleTestSubmit} className="mt-6 space-y-4">
            {quiz.questions.map((question, questionIndex) => <fieldset id={`question-${question.id}`} key={question.id} className="rounded-2xl border border-slate-200 bg-white p-5"><legend className="sr-only">Question {questionIndex + 1}</legend><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Question {questionIndex + 1}</p><h2 className="mt-2 text-base font-extrabold leading-6 text-slate-900">{question.questionText}</h2><div className="mt-4 grid gap-2 sm:grid-cols-2">{question.options.map((option, optionIndex) => <label key={`${question.id}-${optionIndex}`} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition ${Number(answers[question.id]) === optionIndex ? "border-blue-400 bg-blue-50 text-blue-900" : "border-slate-200 bg-slate-50/60 text-slate-700 hover:border-blue-200"}`}><input type="radio" name={`question-${question.id}`} checked={Number(answers[question.id]) === optionIndex} onChange={() => setAnswers((current) => ({ ...current, [question.id]: optionIndex }))} className="mt-0.5 accent-blue-700" /><span>{option}</span></label>)}</div></fieldset>)}
            <div className="flex flex-col justify-between gap-3 rounded-2xl bg-blue-50/70 p-4 sm:flex-row sm:items-center"><p className="text-xs leading-5 text-blue-900"><ShieldCheck size={15} className="mr-1 inline" /> Your answers are saved with this application.</p><button type="submit" disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white shadow-md disabled:opacity-60">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={16} />} Submit test</button></div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-8 text-center"><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Start a conversation</p><h1 className="mt-2 text-4xl font-black tracking-tight text-slate-950 sm:text-5xl">Apply to join us</h1><p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-500">Tell us a little about yourself and the area of real estate you would like to learn.</p></div>
      <form onSubmit={handleApplicationSubmit} className="rounded-[2rem] border border-white/80 bg-white/85 p-6 shadow-xl shadow-blue-950/5 backdrop-blur-sm sm:p-9">
        {error && <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700" role="alert">{error}</div>}
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block sm:col-span-2"><span className="mb-2 block text-sm font-semibold text-slate-700">Full name</span><input type="text" name="name" value={form.name} onChange={updateForm} required autoComplete="name" className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100" placeholder="Your full name" /></label>
          <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Email address</span><input type="email" name="email" value={form.email} onChange={updateForm} required autoComplete="email" className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100" placeholder="you@example.com" /></label>
          <label className="block"><span className="mb-2 block text-sm font-semibold text-slate-700">Phone number</span><input type="tel" name="phone" value={form.phone} onChange={updateForm} required autoComplete="tel" className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100" placeholder="+92 …" /></label>
          <label className="block sm:col-span-2"><span className="mb-2 block text-sm font-semibold text-slate-700">Training field</span><select name="field" value={form.field} onChange={updateForm} required disabled={loadingCourses} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100"><option value="">{loadingCourses ? "Loading training fields…" : "Choose a training field"}</option>{courses.map((course) => <option key={course.slug} value={course.slug}>{course.title}</option>)}</select></label>
          <label className="block sm:col-span-2"><span className="mb-2 block text-sm font-semibold text-slate-700">Message <span className="font-normal text-slate-400">(optional)</span></span><textarea name="message" value={form.message} onChange={updateForm} rows={4} className="w-full resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-100" placeholder="What interests you about real estate?" /></label>
        </div>
        <fieldset className="mt-6 rounded-2xl border border-blue-100 bg-blue-50/50 p-4"><legend className="px-2 text-sm font-bold text-slate-800">Application assessment</legend><div className="mt-2 grid gap-3 sm:grid-cols-2"><label className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-4 transition ${testOption === "take" ? "border-blue-400 ring-2 ring-blue-100" : "border-slate-200"}`}><input type="radio" name="testOption" value="take" checked={testOption === "take"} onChange={() => setTestOption("take")} className="mt-1 accent-blue-700" /><span><strong className="block text-sm text-slate-900">Take the training test</strong><span className="mt-1 block text-xs leading-5 text-slate-500">Take the published, administrator-reviewed test for the selected training. If no test is available, choose to apply without one.</span></span></label><label className={`flex cursor-pointer items-start gap-3 rounded-xl border bg-white p-4 transition ${testOption === "skip" ? "border-blue-400 ring-2 ring-blue-100" : "border-slate-200"}`}><input type="radio" name="testOption" value="skip" checked={testOption === "skip"} onChange={() => setTestOption("skip")} className="mt-1 accent-blue-700" /><span><strong className="block text-sm text-slate-900">Apply without a test</strong><span className="mt-1 block text-xs leading-5 text-slate-500">Your choice will be clearly recorded in the admin applicant list.</span></span></label></div></fieldset>
        <button type="submit" disabled={busy || loadingCourses || !courses.length} className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-700/15 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60">{busy ? <LoaderCircle size={17} className="animate-spin" /> : testOption === "take" ? <ClipboardCheck size={17} /> : <UserRound size={17} />}{busy ? "Submitting…" : testOption === "take" ? "Submit application and start test" : "Submit application without test"}</button>
        <p className="mt-4 text-center text-xs leading-5 text-slate-400">Applications, assessment choice, scores, and training time are stored by the Laravel API.</p>
      </form>
    </div>
  );
}

export default function ApplyPage() {
  return <AuthGuard><section className="min-h-[65vh] px-4 py-12 sm:px-6 lg:py-16"><ApplicationFlow /></section></AuthGuard>;
}
