"use client";
import { useRef, useState } from "react";
import { apiRequest, getApiToken } from "@/lib/api";

const button="min-h-11 rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-blue-800 dark:border-slate-600 dark:text-blue-300 disabled:opacity-50";
export default function AiAssessmentReviews({testId}){
  const [data,setData]=useState(null);
  const [grades,setGrades]=useState({});
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const locked=useRef(false);
  const key=(attempt,question)=>attempt+":"+question;
  const patch=(attempt,question,values)=>setGrades((old)=>({...old,[key(attempt,question)]:{...old[key(attempt,question)],...values}}));
  async function run(action){
    if(locked.current)return;
    locked.current=true;setBusy(true);setMessage("");
    const token=getApiToken();
    const current=()=>getApiToken()===token;
    try{await action(token,current);}catch(cause){if(current())setMessage(cause.message||"Request could not be confirmed.");}
    finally{locked.current=false;setBusy(false);}
  }
  async function fetchPage(token,page=1){return apiRequest("admin/training-tests/"+testId+"/pending-reviews?page="+page,{auth:token});}
  function load(page=1){return run(async(token,current)=>{const next=await fetchPage(token,page);if(current()){setData(next);setGrades({});}});}
  function suggest(attempt,question){return run(async(token,current)=>{
    const response=await apiRequest("admin/assessment-reviews/"+attempt.id+"/suggest",{method:"POST",auth:token,timeoutMs:110000,body:{question_id:question.id}});
    if(current()){patch(attempt.id,question.id,{marks:String(response.suggestion.marks),feedback:response.suggestion.feedback});setMessage("AI suggestion loaded. Check the rubric and edit marks before finalizing.");}
  });}
  function finalize(attempt){
    if(!window.confirm("Finalize these reviewed marks? This creates the final saved result."))return;
    return run(async(token,current)=>{
      const marks={},feedback={};
      for(const question of attempt.questions){
        const grade=grades[key(attempt.id,question.id)];
        if(grade?.marks==null||grade.marks===""||!Number.isInteger(Number(grade.marks))||Number(grade.marks)<0||Number(grade.marks)>question.max_points)throw new Error("Enter valid whole-number marks for every descriptive answer.");
        marks[question.id]=Number(grade.marks);feedback[question.id]=grade.feedback||"";
      }
      const result=await apiRequest("admin/assessment-reviews/"+attempt.id+"/finalize",{method:"POST",auth:token,body:{marks,feedback}});
      if(current()){setData((old)=>({...old,attempts:old.attempts.filter((item)=>item.id!==attempt.id)}));setMessage("Review finalized: "+result.result.earned_points+"/"+result.result.total_points+" marks. "+(result.result.passed?"Passed":"Not passed"));}
    });
  }
  return <div className="mt-4 space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h4 className="font-bold">Descriptive answer review</h4><p className="text-xs text-slate-500">AI suggestions are advisory; an administrator must approve the final grade.</p></div><button type="button" className={button} disabled={busy} onClick={()=>load()}>Load pending reviews</button></div>
    {message&&<p role="status" className="break-words text-sm">{message}</p>}
    {data&&data.attempts.length===0&&<p className="text-sm text-slate-500">No pending attempts on this page.</p>}
    {data?.attempts.map((attempt)=><article key={attempt.id} className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700"><h5 className="font-bold">{attempt.learner||"Learner"} · Attempt {attempt.number}</h5><p className="text-sm">Objective marks: {attempt.objective_points} · Total possible: {attempt.total_points}</p>
      {attempt.questions.map((question)=>{const grade=grades[key(attempt.id,question.id)]||{};return <div key={question.id} className="min-w-0 space-y-2 rounded-xl bg-slate-100 p-3 text-sm dark:bg-slate-800"><p className="font-bold">{question.question}</p><p className="whitespace-pre-wrap break-words"><strong>Learner answer:</strong> {question.answer}</p><p className="whitespace-pre-wrap break-words"><strong>Model answer:</strong> {question.model_answer}</p><p className="whitespace-pre-wrap break-words"><strong>Saved rubric:</strong> {question.rubric}</p><button type="button" disabled={busy} className={button} onClick={()=>suggest(attempt,question)}>Suggest marks with AI</button><label className="block">Marks (0–{question.max_points})<input className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 dark:border-slate-600 dark:bg-slate-900" type="number" min="0" max={question.max_points} step="1" value={grade.marks??""} onChange={(event)=>patch(attempt.id,question.id,{marks:event.target.value})}/></label><label className="block">Review feedback<textarea rows={3} maxLength={2000} className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 dark:border-slate-600 dark:bg-slate-900" value={grade.feedback||""} onChange={(event)=>patch(attempt.id,question.id,{feedback:event.target.value})}/></label></div>;})}
      <button type="button" disabled={busy} onClick={()=>finalize(attempt)} className="min-h-11 rounded-xl bg-blue-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Finalize reviewed result</button>
    </article>)}
    {data&&(data.page>1||data.has_more)&&<div className="flex gap-2"><button type="button" className={button} disabled={busy||data.page<=1} onClick={()=>load(data.page-1)}>Previous</button><button type="button" className={button} disabled={busy||!data.has_more} onClick={()=>load(data.page+1)}>Next</button></div>}
  </div>;
}
