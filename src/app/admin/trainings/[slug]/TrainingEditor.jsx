"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, Clock3, FileText, Image as ImageIcon, LoaderCircle, Play, Plus, Save, Trash2, Upload, WandSparkles } from "lucide-react";
import { deleteTrainingResource, generateAdminQuiz, getAdminCourse, getAdminQuiz, reorderTrainingResources, saveAdminQuiz, updateCourse, uploadTrainingResource } from "@/lib/content";
import { courseIconOptions, CourseIcon } from "@/lib/icons";

const EMPTY_QUESTION = { questionText: "", options: ["", "", "", ""], correctOptionIndex: 0, explanation: "" };

function ResourceManager({ slug, subsectionSlug = null, resources = [], onUpdated }) {
  const [type, setType] = useState("video");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function addResource(event) {
    event.preventDefault();
    const resourceForm = event.currentTarget;
    setBusy(true);
    setMessage("");
    try {
      await uploadTrainingResource(slug, { type, title: title.trim() || file?.name || "Training video", url: type === "video" ? url.trim() : undefined, file: type === "video" ? undefined : file, subsectionSlug });
      setTitle("");
      setUrl("");
      setFile(null);
      resourceForm.reset();
      setMessage("Resource added. It appears at the end of this sequence.");
      await onUpdated();
    } catch (error) {
      setMessage(error.message || "Could not add the resource.");
    } finally {
      setBusy(false);
    }
  }

  async function moveResource(index, direction) {
    const next = [...resources];
    const destination = index + direction;
    if (destination < 0 || destination >= next.length) return;
    [next[index], next[destination]] = [next[destination], next[index]];
    setBusy(true);
    setMessage("");
    try {
      await reorderTrainingResources(slug, next.map((resource) => resource.id), subsectionSlug);
      await onUpdated();
    } catch (error) {
      setMessage(error.message || "Could not save the resource order.");
    } finally {
      setBusy(false);
    }
  }

  async function removeResource(resource) {
    if (!window.confirm(`Delete “${resource.title}” from this sequence?`)) return;
    setBusy(true);
    setMessage("");
    try {
      await deleteTrainingResource(resource.id);
      await onUpdated();
      setMessage("Resource deleted.");
    } catch (error) {
      setMessage(error.message || "Could not delete this resource.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Ordered resources</p><h4 className="mt-1 text-sm font-extrabold text-slate-900">Arrange videos, PDFs, and images</h4></div><span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-500">{resources.length} items</span></div>
      {message && <p className="mt-3 rounded-lg bg-white px-3 py-2 text-xs text-slate-600" role="status">{message}</p>}
      {resources.length > 0 ? <ol className="mt-4 space-y-2">{resources.map((resource, index) => <li key={resource.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">{resource.type === "video" ? <Play size={16} /> : resource.type === "pdf" ? <FileText size={16} /> : <ImageIcon size={16} />}</span><div className="min-w-0 flex-1"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{String(index + 1).padStart(2, "0")} · {resource.type}</p><p className="truncate text-sm font-semibold text-slate-800">{resource.title}</p></div><div className="flex items-center gap-1"><button type="button" onClick={() => moveResource(index, -1)} disabled={busy || index === 0} aria-label="Move resource up" className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-30"><ArrowUp size={16} /></button><button type="button" onClick={() => moveResource(index, 1)} disabled={busy || index === resources.length - 1} aria-label="Move resource down" className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-30"><ArrowDown size={16} /></button><button type="button" onClick={() => removeResource(resource)} disabled={busy} aria-label="Delete resource" className="rounded-lg p-2 text-rose-500 hover:bg-rose-50 disabled:opacity-30"><Trash2 size={16} /></button></div></li>)}</ol> : <p className="mt-4 rounded-xl bg-white px-4 py-3 text-sm text-slate-500">No resources yet. Add the first item below.</p>}
      <form onSubmit={addResource} className="mt-5 grid gap-3 rounded-2xl border border-blue-100 bg-white p-4 md:grid-cols-2">
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Resource type</span><select value={type} onChange={(event) => { setType(event.target.value); setFile(null); }} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"><option value="video">Video URL</option><option value="pdf">PDF / SOP upload</option><option value="image">Image upload</option></select></label>
        <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Display title</span><input value={title} onChange={(event) => setTitle(event.target.value)} required className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" placeholder="e.g. Site visit checklist" /></label>
        {type === "video" ? <label className="block md:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Video URL</span><input type="url" required value={url} onChange={(event) => setUrl(event.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" placeholder="https://www.youtube.com/watch?v=…" /></label> : <label className="block md:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Choose {type === "pdf" ? "PDF file" : "image"}</span><input type="file" required accept={type === "pdf" ? ".pdf,application/pdf" : "image/*"} onChange={(event) => { const selected = event.target.files?.[0] || null; setFile(selected); if (selected && !title) setTitle(selected.name.replace(/\.[^.]+$/, "")); }} className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-bold file:text-blue-700" /><span className="mt-1 block text-[11px] text-slate-400">Maximum upload size: 10 MB. Increase PHP upload limits in XAMPP for larger assets.</span></label>}
        <button type="submit" disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60 md:col-span-2">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />} Add to sequence</button>
      </form>
    </div>
  );
}

function QuizEditor({ quiz, setQuiz, onSave, onGenerate, busy }) {
  function patchQuestion(index, data) {
    setQuiz((current) => ({ ...current, questions: current.questions.map((question, questionIndex) => questionIndex === index ? { ...question, ...data } : question) }));
  }

  function addQuestion() {
    setQuiz((current) => ({ ...current, questions: [...current.questions, { ...EMPTY_QUESTION, id: `new-${Date.now()}`, sortOrder: current.questions.length + 1 }] }));
  }

  function removeQuestion(index) {
    setQuiz((current) => ({ ...current, questions: current.questions.filter((_, questionIndex) => questionIndex !== index) }));
  }

  return (
    <section className="rounded-3xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Applicant test</p><h3 className="mt-1 text-xl font-black tracking-tight text-slate-950">Generated draft · admin-controlled</h3><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Generate questions from the current course and section text, or write your own. Only the admin sees correct answers.</p></div><button type="button" onClick={onGenerate} disabled={busy} className="inline-flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-xs font-bold text-violet-800 disabled:opacity-60"><WandSparkles size={15} /> Generate from course</button></div>
      <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_190px]"><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Test title</span><input value={quiz.title || ""} onChange={(event) => setQuiz((current) => ({ ...current, title: event.target.value }))} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Passing score (%)</span><input type="number" min="1" max="100" value={quiz.passingPercentage || 70} onChange={(event) => setQuiz((current) => ({ ...current, passingPercentage: Math.max(1, Math.min(100, Number(event.target.value) || 1)) }))} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label></div>
      <div className="mt-5 space-y-4">{quiz.questions.map((question, index) => <fieldset key={question.id || index} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5"><legend className="sr-only">Question {index + 1}</legend><div className="flex items-start justify-between gap-3"><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Question {index + 1}</p><button type="button" onClick={() => removeQuestion(index)} aria-label="Delete question" className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"><Trash2 size={16} /></button></div><label className="mt-2 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Question prompt</span><textarea rows={2} value={question.questionText || ""} onChange={(event) => patchQuestion(index, { questionText: event.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-5" placeholder="Write a clear question" /></label><div className="mt-4 grid gap-4 md:grid-cols-[1fr_200px]"><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Answer options (one per line; minimum two)</span><textarea rows={4} value={question.optionsText ?? (question.options || []).join("\n")} onChange={(event) => { const optionsText = event.target.value; const options = optionsText.split("\n").map((item) => item.trim()).filter(Boolean); patchQuestion(index, { optionsText, options, correctOptionIndex: Math.min(Number(question.correctOptionIndex || 0), Math.max(0, options.length - 1)) }); }} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-5" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Correct answer</span><select value={question.correctOptionIndex ?? 0} onChange={(event) => patchQuestion(index, { correctOptionIndex: Number(event.target.value) })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">{(question.options || []).map((option, optionIndex) => <option key={`${question.id}-${optionIndex}`} value={optionIndex}>Option {optionIndex + 1}: {option.slice(0, 36) || "(empty)"}</option>)}</select><span className="mt-2 block text-[11px] leading-4 text-slate-400">The correct option is never sent to applicants.</span></label></div><label className="mt-4 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Explanation (optional)</span><textarea rows={2} value={question.explanation || ""} onChange={(event) => patchQuestion(index, { explanation: event.target.value })} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-5" placeholder="Explain the correct response" /></label></fieldset>)}</div>
      <div className="mt-4 flex flex-wrap justify-between gap-3"><button type="button" onClick={addQuestion} className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-2.5 text-sm font-bold text-blue-700"><Plus size={16} /> Add question</button><button type="button" onClick={onSave} disabled={busy || !quiz.questions.length} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />} Save test</button></div>
    </section>
  );
}

export default function TrainingEditor({ slug }) {
  const [course, setCourse] = useState(null);
  const [quiz, setQuiz] = useState(null);
  const [status, setStatus] = useState("");
  const [statusType, setStatusType] = useState("success");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [quizBusy, setQuizBusy] = useState(false);

  const reloadCourse = useCallback(async () => {
    const updated = await getAdminCourse(slug);
    setCourse(updated);
    return updated;
  }, [slug]);

  useEffect(() => {
    let active = true;
    Promise.all([getAdminCourse(slug), getAdminQuiz(slug)]).then(([item, test]) => {
      if (!active) return;
      setCourse(item);
      setQuiz(test);
    }).catch((error) => {
      if (active) {
        setStatus(error.message || "Could not load this course. Check the Laravel API and your admin session.");
        setStatusType("error");
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);

  function patchCourse(key, value) {
    setCourse((current) => current ? { ...current, [key]: value } : current);
  }

  function patchSubsection(index, key, value) {
    setCourse((current) => {
      if (!current) return current;
      const subsections = [...(current.subsections || [])];
      subsections[index] = { ...subsections[index], [key]: value };
      return { ...current, subsections };
    });
  }

  async function saveCourse(event) {
    event.preventDefault();
    setSaving(true);
    setStatus("");
    try {
      const payload = {
        title: course.title,
        icon: course.icon,
        short_description: course.shortDesc,
        hero_heading: course.heroHeading,
        hero_description: course.heroDescription,
        overview: course.overview,
        estimated_minutes: Number(course.estimatedMinutes),
        is_active: Boolean(course.isActive),
        subsections: (course.subsections || []).map((section, index) => ({
          slug: section.slug,
          title: section.title,
          content: section.content,
          estimated_minutes: Number(section.estimatedMinutes || 10),
          sort_order: index + 1,
          is_active: section.isActive !== false,
        })),
      };
      const response = await updateCourse(slug, payload);
      setCourse(response.course);
      setStatusType("success");
      setStatus("Course settings saved to MySQL.");
    } catch (error) {
      setStatusType("error");
      setStatus(error.message || "Could not save course settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateQuiz() {
    setQuizBusy(true);
    setStatus("");
    try {
      setQuiz(await generateAdminQuiz(slug));
      setStatusType("success");
      setStatus("A new draft was generated from the current course and section content. Review it before saving.");
    } catch (error) {
      setStatusType("error");
      setStatus(error.message || "Could not generate the draft test.");
    } finally {
      setQuizBusy(false);
    }
  }

  async function handleSaveQuiz() {
    setQuizBusy(true);
    setStatus("");
    try {
      const saved = await saveAdminQuiz(slug, {
        title: quiz.title,
        passingPercentage: Number(quiz.passingPercentage || 70),
        questions: quiz.questions.map((question) => ({
          questionText: question.questionText,
          options: (question.options || []).map((option) => option.trim()).filter(Boolean),
          correctOptionIndex: Number(question.correctOptionIndex || 0),
          explanation: question.explanation || null,
        })),
      });
      setQuiz(saved);
      setStatusType("success");
      setStatus("Assessment saved to MySQL.");
    } catch (error) {
      setStatusType("error");
      setStatus(error.message || "Could not save the test. Check that every question has at least two options.");
    } finally {
      setQuizBusy(false);
    }
  }

  if (loading) return <div className="rounded-2xl bg-white/75 p-8 text-sm text-slate-500">Loading training editor…</div>;
  if (!course) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">{status || "Training course not found."}</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><Link href="/admin/trainings" className="text-sm font-semibold text-blue-700 hover:underline">← All trainings</Link><p className="mt-3 text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Content management</p><h2 className="mt-1 flex items-center gap-3 text-2xl font-black tracking-tight text-slate-950"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><CourseIcon name={course.icon} className="h-5 w-5" /></span>{course.title}</h2></div><span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600"><Clock3 size={13} /> {course.estimatedMinutes} min course target</span></div>
      {status && <div className={`rounded-xl border px-4 py-3 text-sm font-semibold ${statusType === "error" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`} role="status">{statusType === "success" && <CheckCircle2 size={15} className="mr-1.5 inline" />}{status}</div>}

      <form onSubmit={saveCourse} className="space-y-6">
        <section className="rounded-3xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 sm:p-7">
          <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Course hero</p><h3 className="mt-1 text-xl font-black tracking-tight text-slate-950">Customize the learner’s first impression</h3></div>
          <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_220px]">
            <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Course title</span><input value={course.title || ""} onChange={(event) => patchCourse("title", event.target.value)} required className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Icon</span><select value={course.icon || "book-open-check"} onChange={(event) => patchCourse("icon", event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">{courseIconOptions.map((icon) => <option key={icon} value={icon}>{icon}</option>)}</select></label>
            <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Hero heading</span><input value={course.heroHeading || ""} onChange={(event) => patchCourse("heroHeading", event.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" placeholder={course.title} /></label>
            <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Course target time (minutes)</span><input type="number" min="1" max="600" value={course.estimatedMinutes || 1} onChange={(event) => patchCourse("estimatedMinutes", Number(event.target.value) || 1)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm" /></label>
            <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Hero description</span><textarea rows={3} value={course.heroDescription || ""} onChange={(event) => patchCourse("heroDescription", event.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm leading-6" /></label>
            <label className="block sm:col-span-2"><span className="mb-1.5 block text-xs font-bold text-slate-600">Course overview</span><textarea rows={5} value={course.overview || ""} onChange={(event) => patchCourse("overview", event.target.value)} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm leading-6" /></label>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={course.isActive !== false} onChange={(event) => patchCourse("isActive", event.target.checked)} className="h-4 w-4 accent-blue-700" /> Course is active</label><button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{saving ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />} Save course settings</button></div>
        </section>
      </form>

      <section className="rounded-3xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 sm:p-7"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Course materials</p><h3 className="mt-1 text-xl font-black tracking-tight text-slate-950">Main resource sequence</h3><p className="mt-2 text-sm text-slate-500">Use the arrows to choose the exact order learners see videos, PDFs, and images.</p></div><ResourceManager slug={slug} resources={course.resources || []} onUpdated={reloadCourse} /></section>

      {course.subsections?.length > 0 && <section className="rounded-3xl border border-white/80 bg-white/85 p-5 shadow-lg shadow-blue-950/5 sm:p-7"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Project sections</p><h3 className="mt-1 text-xl font-black tracking-tight text-slate-950">Content, time targets, and separate media</h3></div><div className="mt-5 space-y-4">{course.subsections.map((section, index) => <details key={section.slug} className="group rounded-2xl border border-slate-200 bg-slate-50/60"><summary className="cursor-pointer px-4 py-4 text-sm font-extrabold text-slate-800">{section.title} <span className="ml-2 text-xs font-semibold text-slate-400">{section.estimatedMinutes} min target</span></summary><div className="border-t border-slate-200 p-4"><div className="grid gap-4 sm:grid-cols-[1fr_180px]"><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Section title</span><input value={section.title || ""} onChange={(event) => patchSubsection(index, "title", event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label><label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Section target (minutes)</span><input type="number" min="1" max="600" value={section.estimatedMinutes || 1} onChange={(event) => patchSubsection(index, "estimatedMinutes", Number(event.target.value) || 1)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label></div><label className="mt-4 block"><span className="mb-1.5 block text-xs font-bold text-slate-600">Section content</span><textarea rows={4} value={section.content || ""} onChange={(event) => patchSubsection(index, "content", event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6" /></label><ResourceManager slug={slug} subsectionSlug={section.slug} resources={section.resources || []} onUpdated={reloadCourse} /></div></details>)}</div><div className="mt-5 flex justify-end"><button type="button" onClick={saveCourse} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-3 text-sm font-bold text-white disabled:opacity-60">{saving ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />} Save course and section settings</button></div></section>}

      {quiz ? <QuizEditor quiz={quiz} setQuiz={setQuiz} onSave={handleSaveQuiz} onGenerate={handleGenerateQuiz} busy={quizBusy} /> : <div className="rounded-2xl bg-white/70 p-6 text-sm text-slate-500">Loading assessment settings…</div>}
      <p className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-xs leading-5 text-amber-900"><strong>Uploaded files:</strong> Laravel stores PDFs and images under <code>storage/app/public/training</code>. For XAMPP, run <code>php artisan storage:link</code> once and make sure <code>upload_max_filesize</code> and <code>post_max_size</code> allow the upload size.</p>
    </div>
  );
}
