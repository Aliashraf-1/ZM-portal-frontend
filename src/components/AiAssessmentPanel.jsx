"use client";

import { useEffect, useRef, useState } from "react";
import { apiRequest, getApiToken } from "@/lib/api";
import { createSubmissionReference, prepareAssessmentVideoSources } from "@/lib/content";

export const AI_TYPES = [
  ["multiple_choice","Multiple choice"], ["multiple_select","Multiple correct answers"],
  ["true_false","True / false"], ["fill_blank","Fill in the blank"], ["short_answer","Short answer"],
  ["long_answer","Descriptive"], ["scenario","Scenario"], ["case_study","Case study"],
  ["practical","Practical"], ["analytical","Analytical"],
];
const inputClass = "min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";
const card = "zd-section-card min-w-0 rounded-2xl border p-4 sm:p-5";
const primary = "min-h-11 rounded-xl bg-blue-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50";
const secondary = "min-h-11 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-blue-800 dark:border-slate-600 dark:text-blue-300 disabled:opacity-50";
function Field({ label, children, wide = false }) { return <label className={"block min-w-0 " + (wide ? "sm:col-span-2" : "")}><span className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{label}</span>{children}</label>; }
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function VideoSourceAnalysis({ resource }) {
  const [job,setJob]=useState(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [consent,setConsent]=useState(false);
  const epoch=useRef(0);
  useEffect(()=>()=>{epoch.current++;},[]);
  async function runAnalysis(process){
    if(busy)return;
    const token=getApiToken(),attempt=++epoch.current;
    const valid=()=>epoch.current===attempt&&getApiToken()===token;
    const url="admin/training-resources/"+resource.id+"/video-analysis";
    setBusy(true);setMessage("");
    try{
      const response=process?await apiRequest(url,{method:"POST",auth:token,body:{consent:true,native_video_consent:true}}):await apiRequest(url,{auth:token});
      if(!valid())return;
      let next=response.job;setJob(next);
      if(!next){setMessage("No saved analysis yet.");return;}
      if(process)while(valid()&&next.status!=="complete"){
        const result=await apiRequest(url+"/step",{method:"POST",auth:token,timeoutMs:210000});
        if(!valid())return;
        next=result.job;
        if(!next)throw new Error("The video analysis response was incomplete.");
        setJob(next);
        if(next.status==="running"){setMessage("A step is already running. Check saved progress before resuming.");break;}
        if(next.status==="paused"){setMessage(next.message||"Analysis paused. Check saved progress before resuming.");break;}
        if(next.status!=="complete")await sleep(Math.max(1000,Math.min(30000,Number(next.retry_after_ms)||1000)));
      }
      if(valid()&&next.status==="complete")setMessage("Saved transcript and lesson objectives are ready for AI question generation. Leave the manual transcript blank to use this source.");
    }catch(cause){
      if(valid()){
        if(cause.payload?.job)setJob(cause.payload.job);
        setMessage(cause.message||"Analysis stopped. Check saved progress before retrying.");
      }
    }finally{if(valid())setBusy(false);}
  }
  return <div className="mb-2 space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
    <p className="text-xs font-bold">Automatic captions and lesson analysis</p>
    <p className="text-xs text-slate-500">Gemini can analyze the uploaded video directly, including speech, visible captions and educational demonstrations, without local FFmpeg. Other configured providers may use local extraction. The original video is not modified.</p>
    <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={consent} onChange={(e)=>setConsent(e.target.checked)}/> I approve sending this lesson’s complete video to Gemini for temporary processing, or extracted audio, text and frames to the configured alternative AI provider. AI processing may incur usage charges.</label>
    <div className="flex flex-wrap gap-2"><button type="button" className={secondary} disabled={busy||!consent} onClick={()=>runAnalysis(true)}>{busy?"Analyzing…":job?.status==="paused"?"Resume analysis":"Analyze video"}</button><button type="button" className={secondary} disabled={busy} onClick={()=>runAnalysis(false)}>Check saved analysis</button>{busy&&<button type="button" className={secondary} onClick={()=>{epoch.current++;setBusy(false);setMessage("Paused after the current server step. Check saved progress before resuming.");}}>Pause</button>}</div>
    {job&&<div className="space-y-1 text-xs"><p>Status: {job.status} · {({gemini_upload:"Sending complete video to Gemini",gemini_wait:"Gemini is processing the video",gemini_extract:"Analyzing speech and visual content",gemini_analyze:"Identifying training objectives"})[job.stage]||job.stage} · {job.processed_seconds}/{job.duration_seconds||0} seconds analyzed · {job.calls} provider calls reserved</p>{job.duration_seconds>0&&<progress className="w-full accent-blue-700" max={job.duration_seconds} value={job.processed_seconds}/>}<p>{job.language?"Language: "+job.language:""} {job.method?" · "+job.method.replaceAll("_"," "):""}</p>{job.analysis&&<details><summary className="cursor-pointer font-semibold">Lesson objectives and extracted transcript</summary><p className="mt-1 font-bold">{job.analysis.topic}</p><p>{job.analysis.summary}</p><ul className="list-disc pl-5">{(job.analysis.objectives||[]).map((objective,i)=><li key={i}>{objective}</li>)}</ul><p className="text-slate-500">Based on {job.analysis.native_video?"native Gemini speech and visual analysis":job.analysis.visual_sampled?"transcript and sampled frame observations":"transcript"}; AI evidence can contain errors. Review against the original lesson before publishing.</p><p className="mt-2 font-semibold">Timestamped speech / captions</p><pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap break-words">{job.transcript||"No speech transcribed."}</pre>{job.visual_notes&&<><p className="mt-2 font-semibold">AI-observed visual evidence</p><pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap break-words">{job.visual_notes}</pre></>}</details>}</div>}
    {message&&<p role="status" className="break-words text-xs">{message}</p>}
  </div>;
}

export default function AiAssessmentPanel({ module, sections, resources, onDraft, onReview }) {
  const [config,setConfig] = useState(null);
  const [probing,setProbing] = useState(false);
  const [connected,setConnected] = useState(false);
  const [jobs,setJobs] = useState([]);
  const [job,setJob] = useState(null);
  const [busy,setBusy] = useState(false);
  const [pausing,setPausing] = useState(false);
  const [error,setError] = useState("");
  const [status,setStatus] = useState("");
  const [extraCount,setExtraCount] = useState(5);
  const [extraType,setExtraType] = useState("multiple_choice");
  const [extraMarks,setExtraMarks] = useState(1);
  const extension = useRef(null);
  const [settings,setSettings] = useState({
    title: module.title + " — AI assessment", description:"", count:25, format:"multiple_choice",
    distribution:Object.fromEntries(AI_TYPES.map(([id])=>[id,id==="multiple_choice"?25:0])),
    difficulty:"mixed", language:"English", style:"mixed", placement_type:"module", section_id:"",
    resource_id:"", points_per_question:1, total_marks:"", pass_percentage:70, duration_minutes:"", max_attempts:"",
    answer_lock_mode:"changeable", partial_credit:false, include_module_text:false, include_section_text:false,
    custom_material:"", topic:"", instructions:"", source_resource_ids:[], video_transcripts:{},
  });
  const run = useRef(0);
  const active = useRef(false);
  const pendingStart = useRef(null);
  const owner = useRef(null);
  const patch = (name,value) => setSettings((old)=>({...old,[name]:value}));
  const validSession = (token, epoch) => active.current && owner.current===token && getApiToken()===token && run.current===epoch;
  useEffect(()=>{
    active.current=true;
    const token=getApiToken();owner.current=token;
    const load=async()=>{
      try {
        const [provider,list]=await Promise.all([apiRequest("admin/ai-assessments/configuration",{auth:token}),apiRequest("admin/training-modules/"+module.id+"/ai-jobs",{auth:token})]);
        if(active.current&&getApiToken()===token){setConfig(provider);setJobs(list.jobs||[]);}
      } catch(cause){if(active.current&&getApiToken()===token)setError(cause.message||"Could not load AI engine.");}
    };
    load();
    return ()=>{active.current=false;run.current++;};
  },[module.id]);

  async function probe(){
    if(probing||busy||pausing)return;
    const token=getApiToken();setProbing(true);setConnected(false);setError("");
    try{
      const response=await apiRequest("admin/ai-assessments/probe",{method:"POST",auth:token,timeoutMs:110000});
      if(active.current&&getApiToken()===token){
        if(response.connected!==true)throw new Error("Provider connection was not confirmed.");
        setConnected(true);
      }
    }catch(cause){if(active.current&&getApiToken()===token)setError(cause.message||"Provider check failed.");}
    finally{if(active.current&&getApiToken()===token)setProbing(false);}
  }
  function record(next) {
    if (!next?.id) throw new Error("The service did not confirm the generation job.");
    setJob(next);
    setJobs((old)=>[next,...old.filter((item)=>item.id!==next.id)].slice(0,15));
    if(next.draft)onDraft(next.draft);
  }
  async function process(initial, token, epoch) {
    let next=initial;
    // Deliberately sequential: each step commits one bounded batch. No automatic
    // POST replay after ambiguous network errors. Reload the stored job first.
    while(validSession(token,epoch)&&next.status!=="complete"){
      try{
        const response=await apiRequest("admin/ai-jobs/"+next.id+"/step",{method:"POST",auth:token,timeoutMs:110000});
        if(!validSession(token,epoch))break;
        next=response.job;record(next);
      }catch(cause){
        if(!validSession(token,epoch))break;
        if(cause.payload?.job)record(cause.payload.job);
        else {
          try {const recovered=await apiRequest("admin/ai-jobs/"+next.id,{auth:token});if(validSession(token,epoch))record(recovered.job);}catch{}
        }
        throw cause;
      }
      if(next.status==="running"){setStatus("A provider call is still running. Check the saved job or explicitly resume after its lease expires.");break;}
      if(next.status==="paused"){setStatus(next.message||"Generation paused. Validated questions are saved.");break;}
      if(next.status!=="complete")await sleep(700);
    }
    if(validSession(token,epoch)&&next.status==="complete")setStatus("All requested questions are saved. Review and publish the draft explicitly.");
  }
  const distribution=settings.format==="mixed"?settings.distribution:{[settings.format]:Number(settings.count)};
  const distTotal=Object.values(distribution).reduce((sum,n)=>sum+Number(n||0),0);
  const count=Number(settings.count);
  const max=config?.limits?.maxQuestions||200;
  const selected=resources.filter((item)=>settings.source_resource_ids.includes(Number(item.id)));
  const eligible=resources.filter((item)=>["pdf","video"].includes(item.type)&&(!settings.section_id||Number(item.section_id??item.subsection_id)===Number(settings.section_id)));
  const totalMarks=settings.total_marks===""?count*Number(settings.points_per_question):Number(settings.total_marks);
  const canStart=config?.configured&&!busy&&Number.isInteger(count)&&count>=1&&count<=max&&distTotal===count&&totalMarks>=count&&totalMarks<=count*100;
  const updateSection=(value)=>setSettings((old)=>({...old,section_id:value,include_section_text:value?old.include_section_text:false,source_resource_ids:[],video_transcripts:{}}));
  async function start(event){
    event.preventDefault();
    if(!canStart||!active.current)return;
    if(!selected.length&&!settings.include_module_text&&!settings.include_section_text&&!settings.custom_material.trim()){setError("Select actual learning materials or paste educational text.");return;}
    if(settings.placement_type==="section"&&!settings.section_id){setError("Select the target section.");return;}
    if(settings.placement_type==="resource"&&!settings.resource_id){setError("Select the target resource.");return;}
    const token=getApiToken(),epoch=++run.current;
    setBusy(true);setError("");setStatus("");
    const payload={...settings,count,distribution,points_per_question:Number(settings.points_per_question),
      total_marks:totalMarks,pass_percentage:Number(settings.pass_percentage),duration_minutes:settings.duration_minutes?Number(settings.duration_minutes):null,max_attempts:settings.max_attempts?Number(settings.max_attempts):null,
      section_id:settings.section_id?Number(settings.section_id):null,resource_id:settings.placement_type==="resource"?Number(settings.resource_id):null,
      video_transcripts:selected.filter((item)=>item.type==="video"&&settings.video_transcripts[item.id]?.trim()).map((item)=>({resource_id:Number(item.id),text:settings.video_transcripts[item.id]}))};
    delete payload.format;
    const signature=JSON.stringify(payload);
    if(pendingStart.current&&pendingStart.current.signature!==signature){setError("A previous start request is unconfirmed. Check recent jobs before changing the request.");setBusy(false);return;}
    const previous=pendingStart.current;
    const reference=previous?.id||createSubmissionReference();
    try{
      // Reconcile an uncertain existing generation request by its original ID.
      // For a fresh job, complete any missing video analysis before posting it.
      if(!previous){
        await prepareAssessmentVideoSources({resources:selected,transcripts:settings.video_transcripts,token,
          active:()=>validSession(token,epoch),onStatus:message=>{if(validSession(token,epoch))setStatus(message);}});
        if(!validSession(token,epoch))return;
      }
      pendingStart.current={id:reference,signature};
      setStatus("Learning sources are ready. Generating assessment questions…");
      const response=await apiRequest("admin/training-modules/"+module.id+"/ai-jobs",{method:"POST",auth:token,body:{...payload,request_id:reference},timeoutMs:110000});
      if(!validSession(token,epoch))return;
      pendingStart.current=null;
      record(response.job);
      await process(response.job,token,epoch);
    }catch(cause){
      if(validSession(token,epoch)){
        if([400,401,403,404,422].includes(cause.status))pendingStart.current=null;
        setError(cause.payload?.job?.message||cause.message||"Generation interrupted. Check saved jobs before retrying.");
      }
    }finally{if(validSession(token,epoch))setBusy(false);}
  }
  async function loadJob(id,resume=false){
    if(busy||pausing)return;
    const token=getApiToken(),epoch=++run.current;
    setBusy(true);setError("");setStatus("");
    try{
      const response=await apiRequest("admin/ai-jobs/"+id,{auth:token});
      if(!validSession(token,epoch))return;
      if(pendingStart.current?.id===id)pendingStart.current=null;
      record(response.job);
      if(resume)await process(response.job,token,epoch);
    }catch(cause){if(validSession(token,epoch))setError(cause.payload?.job?.message||cause.message);}
    finally{if(validSession(token,epoch))setBusy(false);}
  }
  async function extendDraft(){
    if(!job||busy||pausing)return;
    const count=Number(extraCount),points=Number(extraMarks);
    if(!Number.isInteger(count)||count<1||!Number.isInteger(points)||points<1||points>100){setError("Enter valid additional question count and marks.");return;}
    const token=getApiToken(),epoch=++run.current;
    const payload={count,distribution:{[extraType]:count},points_per_question:points};
    const signature=JSON.stringify([job.id,payload]);
    if(extension.current&&extension.current.signature!==signature){setError("Check the previous additional-generation request before changing its settings.");return;}
    const reference=extension.current?.id||createSubmissionReference();
    extension.current={id:reference,signature};
    setBusy(true);setError("");setStatus("");
    try{
      const response=await apiRequest("admin/ai-jobs/"+job.id+"/extend",{method:"POST",auth:token,body:{...payload,extension_id:reference}});
      if(!validSession(token,epoch))return;
      extension.current=null;
      record(response.job);
      await process(response.job,token,epoch);
    }catch(cause){if(validSession(token,epoch)){if([400,401,403,404,422].includes(cause.status))extension.current=null;setError(cause.payload?.job?.message||cause.message);}}
    finally{if(validSession(token,epoch))setBusy(false);}
  }
  async function pause(){
    if(!job||pausing)return;
    const token=getApiToken(),epoch=++run.current;
    setPausing(true);setBusy(false);setError("");
    try{
      const response=await apiRequest("admin/ai-jobs/"+job.id+"/cancel",{method:"POST",auth:token});
      if(validSession(token,epoch)){record(response.job);setStatus("Generation paused. Already committed batches remain saved. An in-flight provider request may still incur charges.");}
    }catch(cause){if(validSession(token,epoch))setError(cause.message||"Pause could not be confirmed. Check the saved job.");}
    finally{if(validSession(token,epoch))setPausing(false);}
  }
  async function readMaterial(event){
    const file=event.target.files?.[0];if(!file)return;
    try{
      if(file.size>240000)throw new Error("Use a UTF-8 text file within 60,000 characters.");
      const text=await file.text();if(text.length>60000||text.includes("\uFFFD"))throw new Error("The selected material is too long or not UTF-8.");
      patch("custom_material",text);
    }catch(cause){setError(cause.message);}
    event.target.value="";
  }
  const choose=(id,checked)=>setSettings((old)=>({...old,source_resource_ids:checked?[...old.source_resource_ids,Number(id)]:old.source_resource_ids.filter((value)=>value!==Number(id))}));
  return <section className="space-y-5">
    <header><p className="text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">AI assessment engine</p><h2 className="mt-1 text-2xl font-extrabold text-slate-950 dark:text-white">Generate from learning materials</h2><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Configure the assessment, generate in saved batches, then review the draft in Test Section. No automatic publishing.</p></header>
    <div className={card} role="status"><p className="font-semibold">{config?config.configured?"Provider settings present":"AI provider not configured":"Checking provider configuration…"}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{config?.configured?"Model: "+config.model+". Credentials are verified when a provider request is made.":"Set OPENAI_API_KEY, OPENAI_BASE_URL and OPENAI_MODEL in the backend environment. Never enter a key in this page."}</p>{config&&<p className="mt-2 text-xs">Limit: {max} questions · {config.limits.batchSize} per batch · {config.limits.dailyCalls} generation calls per administrator per day</p>}{config?.configured&&<div className="mt-3 flex flex-wrap items-center gap-2"><button type="button" className={secondary} disabled={busy||pausing||probing} onClick={probe}>{probing?"Checking…":"Test AI connection"}</button>{connected&&<span className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">Provider returned valid JSON</span>}</div>}</div>
    {error&&<p role="alert" className="break-words rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-200">{error}</p>}
    {status&&<p role="status" className="rounded-xl border border-blue-200 p-3 text-sm dark:border-slate-700">{status}</p>}
    <form onSubmit={start} className={card+" space-y-5"}>
      <fieldset disabled={busy||pausing} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <Field label="Assessment title" wide><input className={inputClass} required maxLength={255} value={settings.title} onChange={(e)=>patch("title",e.target.value)}/></Field>
        <Field label="Number of questions"><input className={inputClass} aria-label="Number of questions" type="number" min="1" max={max} required value={settings.count} onChange={(e)=>patch("count",e.target.value)}/></Field>
        <Field label="Question format"><select className={inputClass} value={settings.format} onChange={(e)=>patch("format",e.target.value)}>{AI_TYPES.map(([id,label])=><option key={id} value={id}>{label}</option>)}<option value="mixed">Mixed — custom distribution</option></select></Field>
        {settings.format==="mixed"&&<div className="grid min-w-0 gap-2 rounded-xl border border-slate-200 p-3 sm:col-span-2 sm:grid-cols-2 dark:border-slate-700"><p className="text-sm font-bold sm:col-span-2">Distribution: {distTotal} / {count}</p>{AI_TYPES.map(([id,label])=><Field key={id} label={label}><input className={inputClass} type="number" min="0" max={max} value={settings.distribution[id]} onChange={(e)=>{const value=Number(e.target.value);setSettings((old)=>({...old,distribution:{...old.distribution,[id]:value}}));}}/></Field>)}</div>}
        <Field label="Difficulty"><select className={inputClass} value={settings.difficulty} onChange={(e)=>patch("difficulty",e.target.value)}>{["easy","medium","hard","mixed"].map((value)=><option key={value}>{value}</option>)}</select></Field>
        <Field label="Language"><select className={inputClass} value={settings.language} onChange={(e)=>patch("language",e.target.value)}><option>English</option><option>Urdu</option></select></Field>
        <Field label="Assessment style"><select className={inputClass} value={settings.style} onChange={(e)=>patch("style",e.target.value)}>{["conceptual","practical","mixed"].map((value)=><option key={value}>{value}</option>)}</select></Field>
        <Field label="Marks per question"><input className={inputClass} type="number" min="1" max="100" required value={settings.points_per_question} onChange={(e)=>patch("points_per_question",e.target.value)}/></Field>
        <Field label="Total marks (optional override)"><input className={inputClass} type="number" min={Math.max(1,count)} max={Math.min(65535,count*100)} value={settings.total_marks} placeholder={String(count*Number(settings.points_per_question))} onChange={(e)=>patch("total_marks",e.target.value)}/></Field>
        <Field label="Passing percentage"><input className={inputClass} type="number" min="1" max="100" required value={settings.pass_percentage} onChange={(e)=>patch("pass_percentage",e.target.value)}/></Field>
        <Field label="Duration (minutes, optional)"><input className={inputClass} type="number" min="1" max="240" value={settings.duration_minutes} onChange={(e)=>patch("duration_minutes",e.target.value)}/></Field>
        <Field label="Attempt limit (optional)"><input className={inputClass} type="number" min="1" max="100" value={settings.max_attempts} onChange={(e)=>patch("max_attempts",e.target.value)}/></Field>
         <Field label="Placement"><select className={inputClass} value={settings.placement_type} onChange={(e)=>patch("placement_type",e.target.value)}><option value="module">After module</option><option value="section">After section</option><option value="resource">After resource</option><option value="final">Final assessment</option></select></Field>
        <Field label="Section (optional source filter)"><select className={inputClass} value={settings.section_id} onChange={(e)=>updateSection(e.target.value)}><option value="">All module resources</option>{sections.map((item)=><option key={item.id} value={item.id}>{item.title}</option>)}</select></Field>
        {settings.placement_type==="resource"&&<Field label="Target resource"><select className={inputClass} value={settings.resource_id} onChange={(e)=>patch("resource_id",e.target.value)} required><option value="">Choose</option>{resources.filter((item)=>["pdf","video"].includes(item.type)).map((item)=><option key={item.id} value={item.id}>{item.title}</option>)}</select></Field>}
        <Field label="Answer locking"><select className={inputClass} value={settings.answer_lock_mode} onChange={(e)=>patch("answer_lock_mode",e.target.value)}><option value="changeable">Changeable</option><option value="lock">Lock first submitted answers</option></select></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.partial_credit} onChange={(e)=>patch("partial_credit",e.target.checked)} className="h-5 w-5 accent-blue-700"/> Partial marks for multiple-correct answers</label>
        <div className="min-w-0 space-y-3 sm:col-span-2"><h3 className="font-bold">Actual learning sources</h3><p className="text-xs text-slate-500">Select up to ten resources. Scanned PDFs require OCR. For uploaded videos, Generate AI assessment automatically prepares missing lesson analysis after your approval. Existing analysis is reused. A verified transcript is optional; external video links still require real lesson content. Selected learning text and instructions are sent to the configured external AI provider; use only materials approved for that processing.</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.include_module_text} onChange={(e)=>patch("include_module_text",e.target.checked)}/> Include module descriptions and overview</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!settings.section_id} checked={settings.include_section_text} onChange={(e)=>patch("include_section_text",e.target.checked)}/> Include selected section content</label>
          <div className="max-h-80 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-slate-700">{eligible.length?eligible.map((item)=><div key={item.id} className="min-w-0"><label className="flex min-h-10 items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-blue-700" checked={settings.source_resource_ids.includes(Number(item.id))} disabled={settings.source_resource_ids.length>=10&&!settings.source_resource_ids.includes(Number(item.id))} onChange={(e)=>choose(item.id,e.target.checked)}/><span className="break-words">{item.title} ({item.type})</span></label>{item.type==="video"&&settings.source_resource_ids.includes(Number(item.id))&&<><VideoSourceAnalysis resource={item}/><textarea aria-label={"Transcript for "+item.title} className={inputClass} rows={4} maxLength={60000} placeholder="Optional for uploaded videos: override automatic analysis with a verified transcript" value={settings.video_transcripts[item.id]||""} onChange={(e)=>{const value=e.target.value;setSettings((old)=>({...old,video_transcripts:{...old.video_transcripts,[item.id]:value}}));}}/></>}</div>):<p className="text-sm text-slate-500">No eligible resources in this selection.</p>}</div>
        </div>
        <Field label="Upload plain-text learning material" wide><input className={inputClass} type="file" accept=".txt,text/plain" onChange={readMaterial}/></Field>
        <Field label="Custom learning text" wide><textarea className={inputClass} rows={5} maxLength={60000} value={settings.custom_material} onChange={(e)=>patch("custom_material",e.target.value)}/></Field>
        <Field label="Specific topic" wide><input className={inputClass} maxLength={500} value={settings.topic} onChange={(e)=>patch("topic",e.target.value)}/></Field>
        <Field label="Additional instructions" wide><textarea className={inputClass} rows={4} maxLength={2000} value={settings.instructions} onChange={(e)=>patch("instructions",e.target.value)}/></Field>
        <Field label="Description for learners" wide><textarea className={inputClass} rows={2} maxLength={4000} value={settings.description} onChange={(e)=>patch("description",e.target.value)}/></Field>
      </fieldset>
      <p className="text-sm">Planned: <strong>{count} questions · {totalMarks} marks</strong>. If a total override is set, integer marks are distributed as evenly as possible.</p>
      <button type="submit" disabled={!canStart||pausing} className={primary}>{busy?"Generating / checking saved batches…":"Generate AI assessment"}</button>
    </form>
    {job&&<section className={card} aria-label="AI generation progress">
      <div className="flex flex-wrap justify-between gap-2"><h3 className="font-bold">{job.title}</h3><span className="text-xs font-bold uppercase">{job.status}</span></div>
      <p className="mt-2 text-sm">{job.generated} / {job.requested} questions validated and saved</p><progress className="mt-2 h-3 w-full accent-blue-700" value={job.generated} max={job.requested||1}/>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Provider calls reserved: {job.calls}/{job.max_calls} · Reported tokens: {job.input_tokens} input + {job.output_tokens} output · {job.unknown_usage_calls} calls with unknown usage</p>
      {job.message&&<p className="mt-3 text-sm">{job.message}</p>}
      {job.status==="complete"&&job.draft?.is_published===false&&<div className="mt-4 grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-3 dark:border-slate-700"><p className="font-bold sm:col-span-3">Generate additional questions</p><Field label="Additional count"><input className={inputClass} type="number" min="1" max={Math.max(1,max-job.generated)} value={extraCount} onChange={(e)=>setExtraCount(e.target.value)}/></Field><Field label="Additional format"><select className={inputClass} value={extraType} onChange={(e)=>setExtraType(e.target.value)}>{AI_TYPES.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></Field><Field label="Marks per additional question"><input className={inputClass} type="number" min="1" max="100" value={extraMarks} onChange={(e)=>setExtraMarks(e.target.value)}/></Field><button type="button" className={primary+" sm:col-span-3"} disabled={busy||pausing||job.generated>=max} onClick={extendDraft}>Generate additional questions</button><p className="text-xs text-slate-500 sm:col-span-3">Uses the original source material and generation settings. Existing draft questions are preserved.</p></div>}
      <div className="mt-4 flex flex-wrap gap-2">{job.status!=="complete"&&<><button type="button" disabled={busy||pausing} className={primary} onClick={()=>loadJob(job.id,true)}>Resume generation</button><button type="button" disabled={pausing} className={secondary} onClick={pause}>Pause generation</button></>}<button type="button" className={secondary} disabled={busy||pausing} onClick={()=>loadJob(job.id)}>Check saved job</button>{job.test_id&&<button type="button" className={secondary} disabled={busy||pausing} onClick={onReview}>Review saved draft</button>}</div>
    </section>}
    <section className={card}><h3 className="font-bold">Recent generation jobs</h3><p className="mt-1 text-xs text-slate-500">Reopen a job after refreshing this page. Only your own generation jobs appear here.</p><div className="mt-3 space-y-2">{jobs.length?jobs.map((item)=><button type="button" key={item.id} disabled={busy||pausing} onClick={()=>loadJob(item.id)} className={secondary+" flex w-full flex-wrap justify-between gap-2 text-left"}><span className="min-w-0 break-words">{item.title}</span><span>{item.generated}/{item.requested} · {item.status}</span></button>):<p className="text-sm text-slate-500">No saved jobs yet.</p>}</div></section>
  </section>;
}
